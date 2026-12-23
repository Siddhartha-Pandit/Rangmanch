import { _electron as electron, expect, test } from '@playwright/test'
import { resolve } from 'path'

test('opens the main Electron window with security settings enabled', async () => {
  const appDir = resolve(__dirname, '../..')
  const electronApp = await electron.launch({
    args: [resolve(appDir, 'out/main/index.js')]
  })

  try {
    const window = await electronApp.firstWindow()
    await window.waitForLoadState('domcontentloaded')

    const title = await window.title()
    expect(title).toBe('Rangmanch')

    const heading = window.locator('h1')
    await expect(heading).toHaveText('Rangmanch')

    const hasBridge = await window.evaluate(() => {
      return Boolean((window as unknown as { rangmanch?: unknown }).rangmanch)
    })
    expect(hasBridge).toBe(true)

    const hasNodeRequire = await window.evaluate(() => {
      return typeof (window as unknown as { require?: unknown }).require !== 'undefined'
    })
    expect(hasNodeRequire).toBe(false)
  } finally {
    await electronApp.close()
  }
})
