import { createHash } from 'crypto'
import { randomUUID } from 'crypto'
import { describe, expect, it } from 'vitest'
import { parseRgmArchive, serializeRgmArchive } from '../../src/main/rgm/archive'
import { CommandProcessor, createEmptyProject } from '../../src/shared/commands'

describe('Audio editing commands', () => {
  it('trims, splits, sets volume/fades, and survives .rgm round-trip', () => {
    const processor = new CommandProcessor(createEmptyProject({ fps: 24 }))
    processor.execute({ type: 'project.update', payload: { durationFrames: 48 } })

    const audioId = randomUUID()
    const assetHash = createHash('sha256').update('fake-audio').digest('hex')

    expect(
      processor.execute({
        type: 'asset.import',
        payload: {
          layerId: audioId,
          asset: {
            id: assetHash,
            kind: 'audio',
            originalName: 'dialogue.wav',
            seconds: 2
          }
        }
      }).ok
    ).toBe(true)

    expect(
      processor.execute({
        type: 'audio.trim',
        payload: { layerId: audioId, trimIn: 0.25, trimOut: 1.75 }
      }).ok
    ).toBe(true)

    expect(
      processor.execute({
        type: 'audio.volume',
        payload: { layerId: audioId, volume: 0.8 }
      }).ok
    ).toBe(true)

    expect(
      processor.execute({
        type: 'audio.fade',
        payload: { layerId: audioId, fadeIn: 0.2, fadeOut: 0.3 }
      }).ok
    ).toBe(true)

    const splitId = randomUUID()
    expect(
      processor.execute({
        type: 'audio.split',
        payload: { layerId: audioId, splitFrame: 25, newLayerId: splitId }
      }).ok
    ).toBe(true)

    const p = processor.getProject()
    expect(p.layers[audioId]?.duration).toBe(24)
    expect(p.layers[splitId]?.startFrame).toBe(25)
    expect(p.layers[splitId]?.duration).toBe(24)

    const bytes = serializeRgmArchive(p)
    const reopened = parseRgmArchive(bytes)
    expect(reopened.ok).toBe(true)
    if (reopened.ok) {
      expect(reopened.project.layers[audioId]?.mediaSettings?.volume).toBe(0.8)
      expect(reopened.project.layers[audioId]?.mediaSettings?.fadeIn).toBe(0.2)
      expect(reopened.project.layers[splitId]?.startFrame).toBe(25)
    }
  })
})
