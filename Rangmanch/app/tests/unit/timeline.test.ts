import { randomUUID } from 'crypto'
import { describe, expect, it } from 'vitest'
import { CommandProcessor, createEmptyProject } from '../../src/shared/commands'

describe('Timeline and cel commands', () => {
  it('adds, holds, copies, and deletes cels for a 24-frame animation', () => {
    const processor = new CommandProcessor(createEmptyProject({ fps: 24 }))
    const layerId = processor.getProject().layerOrder[0]!
    const cel1Id = Object.keys(processor.getProject().cels)[0]!

    // Draw on frame 1
    processor.execute({
      type: 'stroke.add',
      payload: {
        celId: cel1Id,
        brushId: 'pen-gel',
        color: '#B4233C',
        size: 10,
        opacity: 1,
        points: [{ x: 10, y: 10, pressure: 0.5, tiltX: 0, tiltY: 0, time: 0 }]
      }
    })

    // Hold cel 1 for 2 frames
    expect(
      processor.execute({
        type: 'cel.hold',
        payload: { celId: cel1Id, holdFrames: 2 }
      }).ok
    ).toBe(true)

    // Overlapping add at frame 2 should fail
    expect(
      processor.execute({
        type: 'cel.add',
        payload: { layerId, startFrame: 2, holdFrames: 1 }
      }).ok
    ).toBe(false)

    // Add cels up to frame 24
    const cel2Id = randomUUID()
    expect(
      processor.execute({
        type: 'cel.add',
        payload: { celId: cel2Id, layerId, startFrame: 3, holdFrames: 1 }
      }).ok
    ).toBe(true)

    // Copy cel 1 (holdFrames=2) to frame 23 -> covers frames 23..24
    const cel24Id = randomUUID()
    expect(
      processor.execute({
        type: 'cel.copy',
        payload: { sourceCelId: cel1Id, newCelId: cel24Id, targetStartFrame: 23 }
      }).ok
    ).toBe(true)

    const project = processor.getProject()
    expect(project.durationFrames).toBe(24)
    expect(project.cels[cel24Id]?.actionIds).toHaveLength(1)

    // Delete cel2Id and undo
    expect(processor.execute({ type: 'cel.delete', payload: { celId: cel2Id } }).ok).toBe(true)
    expect(processor.getProject().cels[cel2Id]).toBeUndefined()
    expect(processor.undo().ok).toBe(true)
    expect(processor.getProject().cels[cel2Id]).toBeDefined()
  })
})
