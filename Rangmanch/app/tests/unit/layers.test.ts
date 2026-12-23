import { randomUUID } from 'crypto'
import { describe, expect, it } from 'vitest'
import { parseRgmArchive, serializeRgmArchive } from '../../src/main/rgm/archive'
import { CommandProcessor, createEmptyProject } from '../../src/shared/commands'

describe('Layer actions (duplicate, merge, group, blend, clip)', () => {
  it('duplicates, merges, groups, clips, and survives .rgm round-trip', () => {
    const processor = new CommandProcessor(createEmptyProject())
    const baseLayerId = processor.getProject().layerOrder[0]!
    const baseCelId = Object.keys(processor.getProject().cels)[0]!

    // Draw a stroke on base layer
    processor.execute({
      type: 'stroke.add',
      payload: {
        celId: baseCelId,
        brushId: 'pen-gel',
        color: '#B4233C',
        size: 10,
        opacity: 1,
        points: [{ x: 20, y: 20, pressure: 0.5, tiltX: 0, tiltY: 0, time: 0 }]
      }
    })

    // Duplicate layer
    const dupId = randomUUID()
    expect(
      processor.execute({
        type: 'layer.duplicate',
        payload: { layerId: baseLayerId, newLayerId: dupId }
      }).ok
    ).toBe(true)
    expect(processor.getProject().layerOrder).toEqual([baseLayerId, dupId])

    // Update blend mode & clipping
    expect(
      processor.execute({
        type: 'layer.update',
        payload: { layerId: dupId, blendMode: 'multiply', clipped: true, opacity: 0.6 }
      }).ok
    ).toBe(true)

    // Group both layers
    const groupId = randomUUID()
    expect(
      processor.execute({
        type: 'layer.group',
        payload: { groupId, name: 'Character', layerIds: [baseLayerId, dupId] }
      }).ok
    ).toBe(true)
    expect(processor.getProject().layers[baseLayerId]?.parentId).toBe(groupId)

    // Round-trip through .rgm
    const bytes = serializeRgmArchive(processor.getProject())
    const reopened = parseRgmArchive(bytes)
    expect(reopened.ok).toBe(true)
    if (reopened.ok) {
      expect(reopened.project.layers[dupId]?.blendMode).toBe('multiply')
      expect(reopened.project.layers[dupId]?.clipped).toBe(true)
      expect(reopened.project.layers[baseLayerId]?.parentId).toBe(groupId)
    }

    // Merge dupId into baseLayerId
    expect(
      processor.execute({
        type: 'layer.merge',
        payload: { sourceLayerId: dupId, targetLayerId: baseLayerId }
      }).ok
    ).toBe(true)
    expect(processor.getProject().layers[dupId]).toBeUndefined()
    expect(processor.getProject().cels[baseCelId]?.actionIds).toHaveLength(2)

    // Undo merge restores dupId
    expect(processor.undo().ok).toBe(true)
    expect(processor.getProject().layers[dupId]).toBeDefined()
  })

  it('blocks merging a media layer into a drawing layer', () => {
    const processor = new CommandProcessor(createEmptyProject())
    const baseLayerId = processor.getProject().layerOrder[0]!
    const mediaId = randomUUID()

    expect(
      processor.execute({
        type: 'layer.add',
        payload: { id: mediaId, name: 'Photo', layerType: 'image', parentId: null }
      }).ok
    ).toBe(true)

    const mergeRes = processor.execute({
      type: 'layer.merge',
      payload: { sourceLayerId: mediaId, targetLayerId: baseLayerId }
    })
    expect(mergeRes.ok).toBe(false)
    if (!mergeRes.ok) {
      expect(mergeRes.error).toContain('drawing layers')
    }
  })
})
