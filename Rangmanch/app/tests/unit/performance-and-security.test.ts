import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { parseRgmArchive, serializeRgmArchive } from '../../src/main/rgm/archive'
import { LocalSettingsStore } from '../../src/main/settings'
import { CommandProcessor, createEmptyProject } from '../../src/shared/commands'

describe('TRD performance targets and settings persistence', () => {
  it('opens a 100-frame project in well under 3 seconds', () => {
    const processor = new CommandProcessor(createEmptyProject({ width: 1920, height: 1080, fps: 24 }))
    const layerId = processor.getProject().layerOrder[0]!
    const cel1Id = Object.keys(processor.getProject().cels)[0]!

    processor.execute({
      type: 'stroke.add',
      payload: {
        celId: cel1Id,
        brushId: 'pen-gel',
        color: '#B4233C',
        size: 14,
        opacity: 1,
        points: Array.from({ length: 20 }, (_, i) => ({
          x: i * 50,
          y: 200 + Math.sin(i) * 40,
          pressure: 0.7,
          tiltX: 0,
          tiltY: 0,
          time: i * 10
        }))
      }
    })

    for (let f = 2; f <= 100; f++) {
      processor.execute({
        type: 'cel.copy',
        payload: { sourceCelId: cel1Id, targetStartFrame: f }
      })
    }

    expect(processor.getProject().durationFrames).toBe(100)
    const bytes = serializeRgmArchive(processor.getProject())

    const t0 = performance.now()
    const reopened = parseRgmArchive(bytes)
    const elapsedMs = performance.now() - t0

    expect(reopened.ok).toBe(true)
    expect(elapsedMs).toBeLessThan(3000)
  })

  it('persists and reloads settings.json with theme and shortcuts', () => {
    const dir = mkdtempSync(join(tmpdir(), 'rangmanch-settings-'))
    try {
      const store = new LocalSettingsStore(dir)
      expect(store.load().theme).toBe('system')
      store.save({ theme: 'dark', brushSize: 32, shortcuts: { brush: 'p', eraser: 'e', fill: 'g', selection: 'l', fitView: '0', play: ' ' } })
      const reloaded = store.load()
      expect(reloaded.theme).toBe('dark')
      expect(reloaded.brushSize).toBe(32)
      expect(reloaded.shortcuts.brush).toBe('p')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
