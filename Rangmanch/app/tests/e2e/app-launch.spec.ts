import { _electron as electron, expect, test } from '@playwright/test'
import { resolve } from 'path'
import { SIZE_PRESETS } from '../../src/shared/presets'

test('Start screen, New project presets, and Studio shell in light and dark themes at 1280x720', async () => {
  const appDir = resolve(__dirname, '../..')
  const electronApp = await electron.launch({
    args: [resolve(appDir, 'out/main/index.js')]
  })

  try {
    const window = await electronApp.firstWindow()
    await window.waitForLoadState('domcontentloaded')

    const title = await window.title()
    expect(title).toBe('Rangmanch')

    const hasBridge = await window.evaluate(() => {
      return Boolean((window as unknown as { rangmanch?: unknown }).rangmanch)
    })
    expect(hasBridge).toBe(true)

    const hasNodeRequire = await window.evaluate(() => {
      return typeof (window as unknown as { require?: unknown }).require !== 'undefined'
    })
    expect(hasNodeRequire).toBe(false)

    await window.setViewportSize({ width: 1280, height: 720 })

    await expect(window.getByTestId('start-screen')).toBeVisible()

    // Verify theme switching between light and dark palettes
    const initialTheme = await window.evaluate(() =>
      document.documentElement.getAttribute('data-theme')
    )
    expect(initialTheme === 'light' || initialTheme === 'dark').toBe(true)

    await window.getByTestId('theme-toggle').click()
    const toggledTheme = await window.evaluate(() =>
      document.documentElement.getAttribute('data-theme')
    )
    expect(toggledTheme).toBe(initialTheme === 'light' ? 'dark' : 'light')

    // Verify every preset creates a project with the right size
    for (const preset of SIZE_PRESETS) {
      await window.getByTestId('new-project-btn').click()
      await window.getByTestId(`preset-${preset.id}`).click()
      await window.getByTestId('create-project-btn').click()

      const stageInfo = window.getByTestId('studio-stage-info')
      await expect(stageInfo).toBeVisible()
      await expect(stageInfo).toContainText(`${preset.width} × ${preset.height}`)

      if (preset.id === '16:9') {
        const topbarBox = await window.getByTestId('studio-topbar').boundingBox()
        const railBox = await window.getByTestId('studio-tool-rail').boundingBox()
        const rightBox = await window.getByTestId('studio-right-col').boundingBox()
        const timelineBox = await window.getByTestId('studio-timeline').boundingBox()

        expect(topbarBox?.height).toBe(48)
        expect(railBox?.width).toBe(56)
        expect(rightBox?.width).toBe(280)
        expect(timelineBox?.height).toBe(220)

        // Draw a stroke on the WebGL2 canvas and verify it is stored, undone, and redone
        const canvas = window.getByTestId('studio-canvas')
        await expect(canvas).toBeVisible()
        const canvasBox = await canvas.boundingBox()
        expect(canvasBox).not.toBeNull()
        if (canvasBox) {
          await window.mouse.move(canvasBox.x + 40, canvasBox.y + 40)
          await window.mouse.down()
          await window.mouse.move(canvasBox.x + 120, canvasBox.y + 90)
          await window.mouse.up()
        }
        await expect(stageInfo).toContainText('1 strokes')
        await window.getByTestId('undo-btn').click()
        await expect(stageInfo).toContainText('0 strokes')
        await window.getByTestId('redo-btn').click()
        await expect(stageInfo).toContainText('1 strokes')
      }

      await window.getByTestId('home-btn').click()
      await expect(window.getByTestId('start-screen')).toBeVisible()
    }
  } finally {
    await electronApp.close()
  }
})
