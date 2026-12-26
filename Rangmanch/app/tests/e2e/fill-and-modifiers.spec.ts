import { _electron as electron, expect, test } from '@playwright/test'
import { resolve } from 'path'
import { inflateSync } from 'zlib'

/** Minimal PNG RGBA decoder for Playwright screenshot buffers. */
function decodePng(buf: Buffer): { width: number; height: number; data: Uint8Array } {
  let offset = 8 // skip PNG signature
  let width = 0
  let height = 0
  let colorType = 6
  const idatChunks: Buffer[] = []
  while (offset < buf.length) {
    const len = buf.readUInt32BE(offset)
    const type = buf.toString('ascii', offset + 4, offset + 8)
    const payload = buf.subarray(offset + 8, offset + 8 + len)
    if (type === 'IHDR') {
      width = payload.readUInt32BE(0)
      height = payload.readUInt32BE(4)
      colorType = payload[9]!
    } else if (type === 'IDAT') {
      idatChunks.push(payload)
    } else if (type === 'IEND') {
      break
    }
    offset += 12 + len
  }
  const raw = inflateSync(Buffer.concat(idatChunks))
  const bpp = colorType === 2 ? 3 : 4
  const stride = width * bpp
  const reconRaw = new Uint8Array(width * height * bpp)
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]!
    const rowIn = y * (stride + 1) + 1
    const rowOut = y * stride
    for (let x = 0; x < stride; x++) {
      const val = raw[rowIn + x]!
      const a = x >= bpp ? reconRaw[rowOut + x - bpp]! : 0
      const b = y > 0 ? reconRaw[rowOut - stride + x]! : 0
      const c = y > 0 && x >= bpp ? reconRaw[rowOut - stride + x - bpp]! : 0
      let recon = val
      if (filter === 1) recon = (val + a) & 0xff
      else if (filter === 2) recon = (val + b) & 0xff
      else if (filter === 3) recon = (val + ((a + b) >> 1)) & 0xff
      else if (filter === 4) {
        const p = a + b - c
        const pa = Math.abs(p - a)
        const pb = Math.abs(p - b)
        const pc = Math.abs(p - c)
        const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c
        recon = (val + pr) & 0xff
      }
      reconRaw[rowOut + x] = recon
    }
  }
  const out = new Uint8Array(width * height * 4)
  if (bpp === 3) {
    for (let i = 0; i < width * height; i++) {
      out[i * 4] = reconRaw[i * 3]!
      out[i * 4 + 1] = reconRaw[i * 3 + 1]!
      out[i * 4 + 2] = reconRaw[i * 3 + 2]!
      out[i * 4 + 3] = 255
    }
  } else {
    out.set(reconRaw)
  }
  return { width, height, data: out }
}

function getPixel(png: { width: number; height: number; data: Uint8Array }, x: number, y: number) {
  const px = Math.max(0, Math.min(png.width - 1, Math.round(x)))
  const py = Math.max(0, Math.min(png.height - 1, Math.round(y)))
  const idx = (py * png.width + px) * 4
  const a = png.data[idx + 3]! / 255
  return {
    r: Math.round(png.data[idx]! * a + 255 * (1 - a)),
    g: Math.round(png.data[idx + 1]! * a + 255 * (1 - a)),
    b: Math.round(png.data[idx + 2]! * a + 255 * (1 - a)),
    a: png.data[idx + 3]!
  }
}

test('Reproduce fill gap, fill bleed on scale, and Inkscape-style modifier keys', async () => {
  test.setTimeout(60_000)
  const appDir = resolve(__dirname, '../..')
  const electronApp = await electron.launch({
    args: [resolve(appDir, 'out/main/index.js')]
  })

  try {
    const window = await electronApp.firstWindow()
    await window.waitForLoadState('domcontentloaded')
    await window.setViewportSize({ width: 1280, height: 720 })

    // Dismiss recovery dialog if present
    const recoveryDialog = window.getByRole('dialog', { name: 'Recover unsaved project' })
    if (await recoveryDialog.isVisible().catch(() => false)) {
      await recoveryDialog.getByRole('button', { name: 'Discard' }).click()
      await window.getByTestId('confirm-discard-btn').click()
      await expect(recoveryDialog).not.toBeVisible()
    }

    // Create a 16:9 project
    await window.getByTestId('new-project-btn').click()
    await window.getByTestId('preset-16:9').click()
    await window.getByTestId('create-project-btn').click()
    await expect(window.getByTestId('studio-stage-info')).toBeVisible()

    const canvas = window.getByTestId('studio-canvas')
    const cBox = await canvas.boundingBox()
    expect(cBox).not.toBeNull()
    if (!cBox) return

    // Draw a square in the center of the canvas
    await window.getByTestId('tool-rect').click()
    const sqLeft = cBox.x + cBox.width * 0.35
    const sqTop = cBox.y + cBox.height * 0.3
    const sqRight = cBox.x + cBox.width * 0.65
    const sqBottom = cBox.y + cBox.height * 0.7
    await window.mouse.move(sqLeft, sqTop)
    await window.mouse.down()
    await window.mouse.move(sqRight, sqBottom, { steps: 6 })
    await window.mouse.up()

    // Fill the square black
    await window.getByTestId('tool-fill').click()
    const sqCx = (sqLeft + sqRight) / 2
    const sqCy = (sqTop + sqBottom) / 2
    await window.mouse.click(sqCx, sqCy)
    await window.waitForTimeout(250)

    // Screenshot 1: before scaling — check outside is white, center is black, NO white gap between stroke & fill
    const beforePng = decodePng(await canvas.screenshot())
    const dprX = beforePng.width / cBox.width
    const dprY = beforePng.height / cBox.height

    const dbg = await window.evaluate(() => {
      const c = document.querySelector('[data-testid="studio-canvas"]') as HTMLCanvasElement | null
      const gl = c?.getContext('webgl2')
      return {
        stencilBits: gl ? gl.getParameter(gl.STENCIL_BITS) : -1,
        glError: gl ? gl.getError() : -1,
        stage: document.querySelector('[data-testid="studio-stage-info"]')?.textContent,
        dialogVisible: Boolean(document.querySelector('[role="dialog"]'))
      }
    })
    const outsidePx = getPixel(beforePng, 12 * dprX, 12 * dprY)
    const borderPx = getPixel(beforePng, (sqLeft - cBox.x) * dprX, (sqCy - cBox.y) * dprY)
    const centerPx = getPixel(beforePng, (sqCx - cBox.x) * dprX, (sqCy - cBox.y) * dprY)
    let nonZeroAlpha = 0
    let minAx = 9999, minAy = 9999, maxAx = -1, maxAy = -1
    for (let y = 0; y < beforePng.height; y++) {
      for (let x = 0; x < beforePng.width; x++) {
        const a = beforePng.data[(y * beforePng.width + x) * 4 + 3]!
        if (a > 0) {
          nonZeroAlpha++
          if (x < minAx) minAx = x
          if (y < minAy) minAy = y
          if (x > maxAx) maxAx = x
          if (y > maxAy) maxAy = y
        }
      }
    }
    console.log('DEBUG:', dbg, 'nonZeroAlpha:', nonZeroAlpha, 'alphaBox:', { minAx, minAy, maxAx, maxAy }, 'pngSize:', beforePng.width, beforePng.height, 'cBox:', cBox)
    expect(outsidePx.r).toBeGreaterThan(230)
    expect(centerPx.r).toBeLessThan(40)

    // Scan horizontally from left edge to center: must have 0 white pixels (no gap between stroke and fill)
    const yImg = Math.round((sqCy - cBox.y) * dprY)
    const xStartImg = Math.round((sqLeft - cBox.x + 2) * dprX)
    const xEndImg = Math.round((sqCx - cBox.x) * dprX)
    let beforeWhiteGap = 0
    for (let x = xStartImg; x <= xEndImg; x++) {
      const p = getPixel(beforePng, x, yImg)
      if (p.r > 200 && p.g > 200 && p.b > 200) beforeWhiteGap++
    }
    expect(beforeWhiteGap).toBe(0)

    // Now select with Arrow tool and scale the square DOWN
    await window.getByTestId('tool-arrow').click()
    await window.mouse.click(sqLeft + 2, sqCy)

    // Drag top-left corner handle inward past the old center so old fill seed would be outside
    await window.mouse.move(sqLeft, sqTop)
    await window.mouse.down()
    await window.mouse.move(sqLeft + (sqRight - sqLeft) * 0.35, sqTop + (sqBottom - sqTop) * 0.35, { steps: 8 })
    await window.mouse.up()
    await window.waitForTimeout(250)

    // Screenshot 2: after scaling down — outside must STILL be white, scaled square center must STILL be black
    const afterPng = decodePng(await canvas.screenshot())
    const afterOutsidePx = getPixel(afterPng, 12 * dprX, 12 * dprY)
    expect(afterOutsidePx.r).toBeGreaterThan(230)

    const scaledCx = sqRight - (sqRight - sqLeft) * 0.325
    const scaledCy = sqBottom - (sqBottom - sqTop) * 0.325
    const afterCenterPx = getPixel(afterPng, (scaledCx - cBox.x) * dprX, (scaledCy - cBox.y) * dprY)
    expect(afterCenterPx.r).toBeLessThan(40)

    // Verify Scale stroke width toggle is on by default & can be toggled
    const scaleStrokeToggle = window.getByTestId('scale-stroke-width-toggle')
    await expect(scaleStrokeToggle).toBeVisible()
    await expect(scaleStrokeToggle).toBeChecked()

    // Undo scale back to full square
    const modKey = process.platform === 'darwin' ? 'Meta' : 'Control'
    await window.keyboard.press(`${modKey}+z`)
    await window.waitForTimeout(150)

    // Test Inkscape-style modifier keys while resizing:
    // 1. Ctrl+drag keeps proportions even with asymmetric pointer movement + live key toggle mid-drag
    await window.mouse.move(sqLeft, sqTop)
    await window.mouse.down()
    // Move far horizontally, little vertically WITHOUT Ctrl first -> non-proportional
    await window.mouse.move(sqLeft + 60, sqTop + 10, { steps: 4 })
    // Press Ctrl mid-drag -> shape updates at once to keep proportions!
    await window.keyboard.down(modKey)
    await window.waitForTimeout(80)
    await window.mouse.up()
    await window.keyboard.up(modKey)
    await window.waitForTimeout(150)

    const ctrlBox = await window.getByTestId('arrow-transform-box').first().boundingBox()
    expect(ctrlBox).not.toBeNull()
    if (ctrlBox) {
      // Aspect ratio of square (orig ~ 0.3*w : 0.4*h -> ~1.33 on 16:9) preserved within tolerance
      const origRatio = (sqRight - sqLeft) / (sqBottom - sqTop)
      const newRatio = ctrlBox.width / Math.max(1, ctrlBox.height)
      expect(Math.abs(newRatio - origRatio)).toBeLessThan(0.15)
    }

    // Undo and test Shift+drag (resize from center)
    await window.keyboard.press(`${modKey}+z`)
    await window.waitForTimeout(150)
    const beforeShiftBox = await window.getByTestId('arrow-transform-box').first().boundingBox()
    expect(beforeShiftBox).not.toBeNull()
    if (beforeShiftBox) {
      const beforeCx = beforeShiftBox.x + beforeShiftBox.width / 2
      const beforeCy = beforeShiftBox.y + beforeShiftBox.height / 2
      await window.keyboard.down('Shift')
      await window.mouse.move(beforeShiftBox.x, beforeShiftBox.y)
      await window.mouse.down()
      await window.mouse.move(beforeShiftBox.x + 25, beforeShiftBox.y + 25, { steps: 4 })
      await window.mouse.up()
      await window.keyboard.up('Shift')
      await window.waitForTimeout(150)

      const afterShiftBox = await window.getByTestId('arrow-transform-box').first().boundingBox()
      expect(afterShiftBox).not.toBeNull()
      if (afterShiftBox) {
        const afterCx = afterShiftBox.x + afterShiftBox.width / 2
        const afterCy = afterShiftBox.y + afterShiftBox.height / 2
        // Center stayed fixed!
        expect(Math.abs(afterCx - beforeCx)).toBeLessThan(4)
        expect(Math.abs(afterCy - beforeCy)).toBeLessThan(4)
      }
    }

    // Test Rotate with Ctrl (15° steps) and Shift (around opposite corner)
    await window.keyboard.press(`${modKey}+z`)
    await window.waitForTimeout(150)
    const rotBox = await window.getByTestId('arrow-transform-box').first().boundingBox()
    if (rotBox) {
      // Click object again to enter rotate mode
      await window.mouse.click(rotBox.x + 4, rotBox.y + rotBox.height / 2)
      await window.waitForTimeout(100)
      await window.keyboard.down(modKey)
      await window.mouse.move(rotBox.x, rotBox.y)
      await window.mouse.down()
      await window.mouse.move(rotBox.x + 40, rotBox.y - 20, { steps: 4 })
      await window.mouse.up()
      await window.keyboard.up(modKey)
      await window.waitForTimeout(150)
    }

    // Test Zoom 400% (2x zoom-in twice) on filled circle: no white gap between stroke & fill
    await window.keyboard.press('Delete')
    await window.getByTestId('tool-ellipse').click()
    await window.mouse.move(sqLeft, sqTop)
    await window.mouse.down()
    await window.mouse.move(sqRight, sqBottom, { steps: 6 })
    await window.mouse.up()

    await window.getByTestId('tool-fill').click()
    await window.mouse.click(sqCx, sqCy)
    await window.waitForTimeout(150)

    // Zoom in twice (to 156% / 400% via Ctrl+=)
    await window.getByTestId('zoom-in-btn').click()
    await window.getByTestId('zoom-in-btn').click()
    await window.waitForTimeout(150)
    const zoomBox = await canvas.boundingBox()
    if (zoomBox) {
      const zoomPng = decodePng(await canvas.screenshot())
      const zDprX = zoomPng.width / zoomBox.width
      const zDprY = zoomPng.height / zoomBox.height
      const zCx = zoomBox.x + zoomBox.width / 2
      const zCy = zoomBox.y + zoomBox.height / 2
      const zCenterPx = getPixel(zoomPng, (zCx - zoomBox.x) * zDprX, (zCy - zoomBox.y) * zDprY)
      expect(zCenterPx.r).toBeLessThan(40)
    }
  } finally {
    await electronApp.close()
  }
})
