import { describe, expect, it } from 'vitest'
import { CommandProcessor, createEmptyProject } from '../../src/shared/commands'

describe('stroke.add command', () => {
  it('stores vector stroke points, supports undo/redo, and blocks locked or hidden layers', () => {
    const processor = new CommandProcessor(createEmptyProject())
    const project = processor.getProject()
    const layerId = project.layerOrder[0]!
    const celId = Object.keys(project.cels)[0]!

    const res = processor.execute({
      type: 'stroke.add',
      payload: {
        celId,
        brushId: 'pen-gel',
        color: '#B4233C',
        size: 12,
        opacity: 0.9,
        points: [
          { x: 100, y: 100, pressure: 0.5, tiltX: 0, tiltY: 0, time: 0 },
          { x: 140, y: 130, pressure: 0.8, tiltX: 5, tiltY: -2, time: 16 }
        ]
      }
    })

    expect(res.ok).toBe(true)
    const afterAdd = processor.getProject()
    const actionIds = afterAdd.cels[celId]!.actionIds
    expect(actionIds).toHaveLength(1)
    const actionId = actionIds[0]!
    expect(afterAdd.actions[actionId]?.color).toBe('#B4233C')
    expect(afterAdd.strokePoints[actionId]).toHaveLength(2)

    // Undo removes stroke
    expect(processor.undo().ok).toBe(true)
    expect(processor.getProject().cels[celId]!.actionIds).toHaveLength(0)
    expect(processor.getProject().actions[actionId]).toBeUndefined()

    // Redo restores stroke
    expect(processor.redo().ok).toBe(true)
    expect(processor.getProject().cels[celId]!.actionIds).toHaveLength(1)

    // Locking layer blocks drawing
    expect(
      processor.execute({
        type: 'layer.update',
        payload: { layerId, locked: true }
      }).ok
    ).toBe(true)

    const blockedLocked = processor.execute({
      type: 'stroke.add',
      payload: {
        celId,
        brushId: 'pen-gel',
        color: '#1E1E22',
        size: 8,
        opacity: 1,
        points: [{ x: 10, y: 10, pressure: 0.5, tiltX: 0, tiltY: 0, time: 0 }]
      }
    })
    expect(blockedLocked.ok).toBe(false)
    if (!blockedLocked.ok) {
      expect(blockedLocked.error).toContain('Unlock or show this layer to draw')
    }

    // Unlock and hide layer -> also blocks drawing
    expect(
      processor.execute({
        type: 'layer.update',
        payload: { layerId, locked: false, visible: false }
      }).ok
    ).toBe(true)

    const blockedHidden = processor.execute({
      type: 'stroke.add',
      payload: {
        celId,
        brushId: 'pen-gel',
        color: '#1E1E22',
        size: 8,
        opacity: 1,
        points: [{ x: 10, y: 10, pressure: 0.5, tiltX: 0, tiltY: 0, time: 0 }]
      }
    })
    expect(blockedHidden.ok).toBe(false)
  })
})
