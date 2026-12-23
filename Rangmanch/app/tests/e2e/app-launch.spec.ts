import { _electron as electron, expect, test } from '@playwright/test'
import { resolve } from 'path'

test('opens the main Electron window with Studio shell in light and dark themes at 1280x720', async () => {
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

    const topbar = window.getByTestId('studio-topbar')
    const rail = window.getByTestId('studio-tool-rail')
    const rightCol = window.getByTestId('studio-right-col')
    const timeline = window.getByTestId('studio-timeline')

    await expect(topbar).toBeVisible()
    await expect(rail).toBeVisible()
    await expect(rightCol).toBeVisible()
    await expect(timeline).toBeVisible()

    const topbarBox = await topbar.boundingBox()
    const railBox = await rail.boundingBox()
    const rightBox = await rightCol.boundingBox()
    const timelineBox = await timeline.boundingBox()

    expect(topbarBox?.height).toBe(48)
    expect(railBox?.width).toBe(56)
    expect(rightBox?.width).toBe(280)
    expect(timelineBox?.height).toBe(220)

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

    const bgColor = await window.evaluate(() =>
      getComputedStyle(document.body).getPropertyValue('background-color')
    )
    expect(bgColor.length).toBeGreaterThan(0)
  } finally {
    await electronApp.close()
  }
})
