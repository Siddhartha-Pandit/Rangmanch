import { _electron as electron, expect, test } from '@playwright/test'
import { resolve } from 'path'
import { SIZE_PRESETS } from '../../src/shared/presets'

test('Start screen, New project presets, and Studio shell in light and dark themes at 1280x720', async () => {
  test.setTimeout(60_000)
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

    // Dismiss any leftover autosave recovery dialog from prior runs
    const recoveryDialog = window.getByRole('dialog', { name: 'Recover unsaved project' })
    if (await recoveryDialog.isVisible().catch(() => false)) {
      await recoveryDialog.getByRole('button', { name: 'Discard' }).click()
      await window.getByTestId('confirm-discard-btn').click()
      await expect(recoveryDialog).not.toBeVisible()
    }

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

        // Brush & eraser keep separate size/opacity values
        const sizeInput = window.getByLabel('Size value')
        await sizeInput.fill('42')
        await window.getByTestId('tool-eraser').click()
        await expect(sizeInput).toHaveValue('28')
        await sizeInput.fill('60')
        await window.getByTestId('tool-brush').click()
        await expect(sizeInput).toHaveValue('42')

        // Color picker syncs HEX, RGB, HSB, and HSL
        await window.getByTestId('color-swatch-btn').click()
        await expect(window.getByTestId('color-picker-panel')).toBeVisible()
        await window.getByTestId('color-hex-input').fill('#1F4E9A')
        await expect(window.getByTestId('color-r-input')).toHaveValue('31')
        await expect(window.getByTestId('color-g-input')).toHaveValue('78')
        await expect(window.getByTestId('color-b-input')).toHaveValue('154')

        // Close color picker and test collapsible Brushes panel from right activity bar
        await window.getByTestId('right-brushes-btn').click()
        await expect(window.getByTestId('brush-library-panel')).toBeVisible()
        // Clicking again collapses the right panel
        await window.getByTestId('right-brushes-btn').click()
        await expect(window.getByTestId('studio-right-col')).not.toBeVisible()
        // Open Layers panel from right activity bar
        await window.getByTestId('right-layers-btn').click()
        await expect(window.getByTestId('layers-panel')).toBeVisible()
        await window.getByTestId('add-layer-btn').click()
        await expect(window.getByTestId('layer-row-Layer 2')).toBeVisible()
        await window.getByTestId('duplicate-layer-btn').click()
        await expect(window.getByTestId('layer-row-Layer 2 copy')).toBeVisible()
        await window.getByTestId('delete-layer-btn').click()
        await expect(window.getByTestId('layer-row-Layer 2 copy')).not.toBeVisible()

        // Test view zoom and fit view
        await window.getByTestId('zoom-in-btn').click()
        await expect(window.getByTestId('zoom-readout')).toHaveText('125%')
        await window.getByTestId('fit-view-btn').click()
        await expect(window.getByTestId('zoom-readout')).toHaveText('100%')

        // Test timeline: add frame, onion skin, and play
        await window.getByTestId('add-frame-btn').click()
        await expect(window.getByTestId('timeline-readout')).toContainText('/ 2 ·')
        await window.getByTestId('onion-skin-btn').click()
        await window.getByTestId('play-btn').click()
        await window.getByTestId('play-btn').click()

        // Verify native Electron File menu has New, Open, Save, Auto-save, Import, Export, and Theme -> Light/Dark
        const menuInfo = await electronApp.evaluate(({ Menu }) => {
          const appMenu = Menu.getApplicationMenu()
          const fileItem = appMenu?.items.find((i) => i.label === 'File')
          const themeItem = fileItem?.submenu?.items.find((i) => i.label === 'Theme')
          return {
            fileLabels: fileItem?.submenu?.items.map((i) => i.label).filter(Boolean) ?? [],
            themeLabels: themeItem?.submenu?.items.map((i) => i.label).filter(Boolean) ?? []
          }
        })
        expect(menuInfo.fileLabels).toEqual(
          expect.arrayContaining([
            'New project...',
            'Open project...',
            'Save',
            'Save as...',
            'Auto-save',
            'Import media...',
            'Export...',
            'Theme'
          ])
        )
        expect(menuInfo.themeLabels).toEqual(['System', 'Light', 'Dark'])

        // Trigger Export dialog via File -> Export... menu action
        await electronApp.evaluate(({ BrowserWindow }) => {
          BrowserWindow.getAllWindows()[0]?.webContents.send('menu:action', 'file:export')
        })
        await expect(window.getByTestId('export-dialog')).toBeVisible()
        await expect(window.getByTestId('export-fmt-mp4')).toBeVisible()
        await expect(window.getByTestId('export-fmt-svg')).toBeVisible()
        await window.getByTestId('export-cancel-btn').click()
        await expect(window.getByTestId('export-dialog')).not.toBeVisible()

        // Trigger Theme -> Dark via File -> Theme -> Dark menu action
        await electronApp.evaluate(({ BrowserWindow }) => {
          BrowserWindow.getAllWindows()[0]?.webContents.send('menu:action', 'theme:dark')
        })
        const themeAfterMenu = await window.evaluate(() =>
          document.documentElement.getAttribute('data-theme')
        )
        expect(themeAfterMenu).toBe('dark')

        // Test Manch rig mode: add bone, auto weights, done
        await window.getByTestId('manch-mode-btn').click()
        await expect(window.getByTestId('manch-panel')).toBeVisible()
        await window.getByTestId('add-bone-btn').click()
        await expect(window.getByTestId('manch-panel')).toContainText('Bone 1')
        await window.getByTestId('manch-mode-btn').click()
        await expect(window.getByTestId('manch-panel')).not.toBeVisible()

        // Step 25–28: Vector tools present and selectable
        await expect(window.getByTestId('tool-arrow')).toBeVisible()
        await expect(window.getByTestId('tool-node')).toBeVisible()
        await expect(window.getByTestId('tool-pen')).toBeVisible()
        await expect(window.getByTestId('tool-rect')).toBeVisible()
        await expect(window.getByTestId('tool-ellipse')).toBeVisible()
        await expect(window.getByTestId('tool-polygon')).toBeVisible()
        await expect(window.getByTestId('tool-shape-builder')).toBeVisible()
        await expect(window.getByTestId('tool-live-paint')).toBeVisible()
        await expect(window.getByTestId('tool-text')).toBeVisible()
        await window.getByTestId('tool-arrow').click()
        await window.getByTestId('tool-node').click()
        await window.getByTestId('tool-pen').click()
        const penCanvasBox = await window.getByTestId('studio-canvas').boundingBox()
        if (penCanvasBox) {
          // Shape 1
          await window.mouse.click(penCanvasBox.x + 80, penCanvasBox.y + 80)
          await window.mouse.move(penCanvasBox.x + 160, penCanvasBox.y + 120)
          await expect(window.getByTestId('pen-preview-line')).toBeVisible()
          await window.mouse.click(penCanvasBox.x + 160, penCanvasBox.y + 120)
          await window.keyboard.press('Enter')

          // Shape 2
          await window.mouse.click(penCanvasBox.x + 220, penCanvasBox.y + 80)
          await window.mouse.click(penCanvasBox.x + 280, penCanvasBox.y + 120)
          await window.keyboard.press('Enter')
        }
        // Arrow tool: Shift+click multi-select, Ctrl+click toggle (no context menu), click again for rotate cross
        await window.getByTestId('tool-arrow').click()
        await expect(window.getByTestId('arrow-transform-box')).toBeVisible()
        const arrowCanvasBox = await window.getByTestId('studio-canvas').boundingBox()
        const singleBox = await window.getByTestId('arrow-transform-box').locator('polygon').boundingBox()
        if (arrowCanvasBox && singleBox) {
          // Shift+click shape 1 -> 2 separate selection boxes (one per ungrouped object)
          await window.keyboard.down('Shift')
          await window.mouse.click(arrowCanvasBox.x + 120, arrowCanvasBox.y + 100)
          await window.keyboard.up('Shift')
          await expect(window.getByTestId('arrow-transform-box')).toHaveCount(2)

          // Ctrl+G groups -> 1 combined selection box; Ctrl+Shift+G ungroups -> 2 boxes again
          await window.keyboard.press('Control+g')
          await expect(window.getByTestId('arrow-transform-box')).toHaveCount(1)
          await window.keyboard.press('Control+Shift+g')
          await expect(window.getByTestId('arrow-transform-box')).toHaveCount(2)

          // Ctrl+click shape 1 -> removes it and does NOT open context menu
          await window.keyboard.down('Control')
          await window.mouse.click(arrowCanvasBox.x + 120, arrowCanvasBox.y + 100)
          await window.keyboard.up('Control')
          await expect(window.getByTestId('canvas-context-menu')).not.toBeVisible()
          await expect(window.getByTestId('arrow-transform-box')).toHaveCount(1)

          // Click selected shape 2 again -> switches to rotate mode with rotation-center-cross
          const shape2ClickX = singleBox.x + singleBox.width * 0.25
          const shape2ClickY = singleBox.y + singleBox.height * 0.25
          await window.mouse.click(shape2ClickX, shape2ClickY)
          await expect(window.getByTestId('rotation-center-cross')).toBeVisible()
          // Click once more -> back to scale handles
          await window.mouse.click(shape2ClickX, shape2ClickY)
          await expect(window.getByTestId('rotation-center-cross')).not.toBeVisible()
        }
        await window.keyboard.press('ArrowRight')
        if (singleBox && arrowCanvasBox) {
          // Repeat select -> deselect -> select -> right-click 10 times
          const sx = singleBox.x + singleBox.width * 0.5
          const sy = singleBox.y + singleBox.height * 0.5
          for (let rep = 0; rep < 10; rep++) {
            await window.keyboard.press('Escape')
            await expect(window.getByTestId('arrow-transform-box')).toHaveCount(0)
            await window.mouse.click(sx, sy)
            await expect(window.getByTestId('arrow-transform-box')).toHaveCount(1)
            await window.mouse.click(sx, sy, { button: 'right' })
            await expect(window.getByTestId('canvas-context-menu')).toBeVisible()
            await expect(window.getByTestId('canvas-context-menu')).toContainText('Reset box angle')
            await window.keyboard.press('Escape')
            await expect(window.getByTestId('canvas-context-menu')).not.toBeVisible()
          }
        }
        // Node tool Add node button (disabled when < 2 neighboring nodes)
        await window.getByTestId('tool-node').click()
        await expect(window.getByTestId('add-node-btn')).toBeDisabled()
        await window.getByTestId('tool-rect').click()
        await window.getByTestId('tool-shape-builder').click()
        await window.getByTestId('tool-live-paint').click()
        await window.getByTestId('tool-text').click()
        await window.getByTestId('tool-brush').click()
      }

      await window.getByTestId('home-btn').click()
      await expect(window.getByTestId('start-screen')).toBeVisible()
    }
  } finally {
    await electronApp.close()
  }
})

test('UI text cannot be selected anywhere outside input fields and Ctrl+A selects canvas content only', async () => {
  test.setTimeout(60_000)
  const appDir = resolve(__dirname, '../..')
  const electronApp = await electron.launch({
    args: [resolve(appDir, 'out/main/index.js')]
  })

  try {
    const window = await electronApp.firstWindow()
    await window.waitForLoadState('domcontentloaded')

    const getSelectionText = async () =>
      window.evaluate(() => globalThis.getSelection()?.toString().trim() ?? '')

    // 1. StartScreen: Ctrl+A and mouse drag must not select UI text
    await expect(window.getByTestId('start-screen')).toBeVisible()
    const modKey = process.platform === 'darwin' ? 'Meta' : 'Control'
    await window.keyboard.press(`${modKey}+a`)
    expect(await getSelectionText()).toBe('')

    const startBox = await window.getByTestId('start-screen').boundingBox()
    if (startBox) {
      await window.mouse.move(startBox.x + 20, startBox.y + 20)
      await window.mouse.down()
      await window.mouse.move(startBox.x + 300, startBox.y + 180, { steps: 5 })
      await window.mouse.up()
      expect(await getSelectionText()).toBe('')
    }

    // 2. NewProjectDialog: Ctrl+A outside input does not select dialog text; inside input selects only input text
    await window.getByTestId('new-project-btn').click()
    const newProjectDlg = window.getByRole('dialog', { name: 'New project' })
    await expect(newProjectDlg).toBeVisible()
    const dlgBox = await newProjectDlg.boundingBox()
    if (dlgBox) {
      await window.mouse.click(dlgBox.x + 15, dlgBox.y + 15)
      await window.keyboard.press(`${modKey}+a`)
      expect(await getSelectionText()).toBe('')
    }

    const nameInput = newProjectDlg.locator('input').first()
    await nameInput.fill('SelectionTest')
    await nameInput.focus()
    await window.keyboard.press(`${modKey}+a`)
    const inputSel = await window.evaluate(() => {
      const el = document.activeElement as HTMLInputElement | null
      if (!el) return ''
      return el.value.slice(el.selectionStart ?? 0, el.selectionEnd ?? 0)
    })
    expect(inputSel).toBe('SelectionTest')
    expect(await getSelectionText()).toBe('SelectionTest')

    // 3. Create project & enter Studio
    await window.getByTestId('create-project-btn').click()
    await expect(window.getByTestId('studio-topbar')).toBeVisible()

    // Draw a stroke on canvas
    const canvas = window.getByTestId('studio-canvas')
    const cBox = await canvas.boundingBox()
    expect(cBox).toBeTruthy()
    if (cBox) {
      await window.mouse.move(cBox.x + 120, cBox.y + 120)
      await window.mouse.down()
      await window.mouse.move(cBox.x + 220, cBox.y + 180, { steps: 5 })
      await window.mouse.up()

      // Drag starting on canvas and leaving onto right panel/statusbar must not select UI text
      await window.mouse.move(cBox.x + cBox.width - 30, cBox.y + cBox.height - 30)
      await window.mouse.down()
      await window.mouse.move(cBox.x + cBox.width + 120, cBox.y + cBox.height + 60, { steps: 5 })
      await window.mouse.up()
      expect(await getSelectionText()).toBe('')
    }

    // Double-click, triple-click, Shift+click, and drag across Studio UI areas
    const statusText = window.getByTestId('studio-stage-info')
    await expect(statusText).toContainText(/[12] strokes/)
    await statusText.dblclick()
    expect(await getSelectionText()).toBe('')
    await statusText.click({ clickCount: 3 })
    expect(await getSelectionText()).toBe('')
    await statusText.click({ modifiers: ['Shift'] })
    expect(await getSelectionText()).toBe('')

    for (const testId of ['studio-topbar', 'studio-tool-rail', 'studio-right-col', 'studio-timeline']) {
      const loc = window.getByTestId(testId)
      if (await loc.isVisible()) {
        const box = await loc.boundingBox()
        if (box) {
          await window.mouse.move(box.x + 10, box.y + 10)
          await window.mouse.down()
          await window.mouse.move(box.x + Math.min(180, box.width - 10), box.y + Math.min(80, box.height - 10), { steps: 4 })
          await window.mouse.up()
          expect(await getSelectionText()).toBe('')
        }
      }
    }

    // Switch right panels (Layers, Color, Brushes) and ensure Ctrl+A doesn't highlight any panel text
    for (const btnTestId of ['right-layers-btn', 'color-swatch-btn', 'right-brushes-btn']) {
      const btn = window.getByTestId(btnTestId)
      if (await btn.isVisible()) {
        await btn.click()
        await window.keyboard.press(`${modKey}+a`)
        expect(await getSelectionText()).toBe('')
      }
    }

    // Focus toolbar button and press Ctrl+A: no DOM selection, selects canvas object in Arrow mode
    await window.getByTestId('tool-arrow').click()
    await window.getByTestId('tool-arrow').focus()
    await window.keyboard.press(`${modKey}+a`)
    expect(await getSelectionText()).toBe('')
    await window.keyboard.press('Delete')
    await expect(statusText).toContainText('0 strokes')
    await window.keyboard.press(`${modKey}+z`)
    await expect(statusText).toContainText(/[12] strokes/)

    // Open SettingsDialog (via home screen Settings button) & ExportDialog (Ctrl+E): Ctrl+A must not select dialog text
    await window.keyboard.press(`${modKey}+e`)
    const exportDlg = window.getByRole('dialog').first()
    await expect(exportDlg).toBeVisible()
    await window.keyboard.press(`${modKey}+a`)
    expect(await getSelectionText()).toBe('')
    await window.keyboard.press('Escape')
    await expect(exportDlg).not.toBeVisible()

    await window.getByTestId('home-btn').click()
    await expect(window.getByTestId('start-screen')).toBeVisible()
    await window.getByRole('button', { name: 'Settings' }).click()
    const settingsDlg = window.getByRole('dialog').first()
    await expect(settingsDlg).toBeVisible()
    await window.keyboard.press(`${modKey}+a`)
    expect(await getSelectionText()).toBe('')
    await window.keyboard.press('Escape')
    await expect(settingsDlg).not.toBeVisible()
  } finally {
    await electronApp.close()
  }
})
