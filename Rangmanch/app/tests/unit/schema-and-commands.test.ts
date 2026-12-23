import { randomUUID } from 'crypto'
import { describe, expect, it } from 'vitest'
import { CommandProcessor, createEmptyProject } from '../../src/shared/commands'
import { validateProject } from '../../src/shared/schema'

describe('Schema validation', () => {
  it('accepts a valid empty project', () => {
    const project = createEmptyProject({ name: 'Test Scene', width: 1920, height: 1080, fps: 24 })
    const result = validateProject(project)
    expect(result.ok).toBe(true)
  })

  it('rejects out-of-range dimensions, fps, and invalid hex color', () => {
    const project = createEmptyProject()
    const badProject = {
      ...project,
      width: 32,
      fps: 120,
      background: 'not-a-color'
    }
    const result = validateProject(badProject)
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.errors.length).toBeGreaterThanOrEqual(3)
    }
  })

  it('rejects missing layer references in layerOrder', () => {
    const project = createEmptyProject()
    const badProject = {
      ...project,
      layerOrder: [...project.layerOrder, randomUUID()]
    }
    const result = validateProject(badProject)
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.errors.some((e) => e.includes('missing layer'))).toBe(true)
    }
  })

  it('rejects overlapping cels on the same drawing layer', () => {
    const project = createEmptyProject()
    const layerId = project.layerOrder[0]!
    const cel2Id = randomUUID()
    const badProject = {
      ...project,
      cels: {
        ...project.cels,
        [cel2Id]: {
          id: cel2Id,
          layerId,
          startFrame: 1,
          holdFrames: 2,
          actionIds: []
        }
      }
    }
    const result = validateProject(badProject)
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.errors.some((e) => e.includes('overlap'))).toBe(true)
    }
  })

  it('rejects bone parent loops in a rig', () => {
    const project = createEmptyProject()
    const layerId = project.layerOrder[0]!
    const rigId = randomUUID()
    const boneA = randomUUID()
    const boneB = randomUUID()

    const badProject = {
      ...project,
      layers: {
        ...project.layers,
        [layerId]: { ...project.layers[layerId]!, rigId }
      },
      rigs: {
        [rigId]: {
          id: rigId,
          layerId,
          bones: [
            { id: boneA, parentId: boneB, name: 'A', x: 0, y: 0, length: 50, angle: 0 },
            { id: boneB, parentId: boneA, name: 'B', x: 50, y: 0, length: 50, angle: 0 }
          ]
        }
      }
    }
    const result = validateProject(badProject)
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.errors.some((e) => e.includes('cycle'))).toBe(true)
    }
  })
})

describe('Command system and undo/redo history', () => {
  it('adds, undoes, and redoes a layer cleanly', () => {
    const processor = new CommandProcessor(createEmptyProject())
    expect(processor.getProject().layerOrder).toHaveLength(1)

    const newLayerId = randomUUID()
    const addRes = processor.execute({
      type: 'layer.add',
      payload: {
        id: newLayerId,
        name: 'Ink Layer',
        layerType: 'drawing',
        parentId: null
      }
    })
    expect(addRes.ok).toBe(true)
    expect(processor.getProject().layerOrder).toEqual([
      processor.getProject().layerOrder[0],
      newLayerId
    ])
    expect(processor.getProject().layers[newLayerId]?.name).toBe('Ink Layer')
    expect(processor.canUndo()).toBe(true)

    const undoRes = processor.undo()
    expect(undoRes.ok).toBe(true)
    expect(processor.getProject().layerOrder).toHaveLength(1)
    expect(processor.getProject().layers[newLayerId]).toBeUndefined()
    expect(processor.canRedo()).toBe(true)

    const redoRes = processor.redo()
    expect(redoRes.ok).toBe(true)
    expect(processor.getProject().layerOrder).toHaveLength(2)
    expect(processor.getProject().layers[newLayerId]?.name).toBe('Ink Layer')
  })

  it('rejects invalid commands and leaves state unchanged', () => {
    const processor = new CommandProcessor(createEmptyProject())
    const before = processor.getProject()

    const badType = processor.execute({ type: 'layer.fly', payload: {} })
    expect(badType.ok).toBe(false)

    const badOpacity = processor.execute({
      type: 'layer.update',
      payload: { layerId: before.layerOrder[0]!, opacity: 5 }
    })
    expect(badOpacity.ok).toBe(false)

    const deleteLastDrawing = processor.execute({
      type: 'layer.delete',
      payload: { layerId: before.layerOrder[0]! }
    })
    expect(deleteLastDrawing.ok).toBe(false)
    expect(processor.getProject()).toBe(before)
    expect(processor.canUndo()).toBe(false)
  })

  it('holds at least 100 undo steps', () => {
    const processor = new CommandProcessor(createEmptyProject())
    const layerId = processor.getProject().layerOrder[0]!

    for (let i = 1; i <= 120; i++) {
      const res = processor.execute({
        type: 'layer.rename',
        payload: { layerId, name: `Layer ${i}` }
      })
      expect(res.ok).toBe(true)
    }

    expect(processor.getHistorySize()).toBeGreaterThanOrEqual(100)
    expect(processor.getProject().layers[layerId]?.name).toBe('Layer 120')

    for (let i = 0; i < 100; i++) {
      expect(processor.undo().ok).toBe(true)
    }
    expect(processor.getProject().layers[layerId]?.name).toBe('Layer 20')
  })
})
