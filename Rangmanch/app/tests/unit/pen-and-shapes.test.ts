import { describe, expect, it } from 'vitest'
import { CommandProcessor, createEmptyProject } from '../../src/shared/commands'

describe('Step 26: Pen and Shape tools', () => {
  it('adds rectangle, ellipse, and polygon shapes as editable closed paths and supports undo', () => {
    const project = createEmptyProject()
    const layerId = project.layerOrder[0]!
    const celId = Object.values(project.cels).find((c) => c.layerId === layerId)!.id
    const processor = new CommandProcessor(project)

    const rectRes = processor.execute({
      type: 'shape.add',
      payload: {
        celId,
        shape: 'rectangle',
        x: 100,
        y: 120,
        width: 200,
        height: 150,
        stroke: { brushId: 'pen', color: '#1E1E22', size: 4, opacity: 1, seed: 0, ends: 'round' },
        fill: '#B4233C'
      }
    })
    expect(rectRes.ok).toBe(true)

    const rectActionId = Object.keys(processor.getProject().paths)[0]!
    const rectPath = processor.getProject().paths[rectActionId]!
    expect(rectPath.subpaths[0]!.closed).toBe(true)
    expect(rectPath.subpaths[0]!.nodes).toHaveLength(4)
    expect(rectPath.fill).toBe('#B4233C')

    const ellipseRes = processor.execute({
      type: 'shape.add',
      payload: {
        celId,
        shape: 'ellipse',
        x: 300,
        y: 200,
        width: 120,
        height: 80,
        stroke: { brushId: 'pen', color: '#1F4E9A', size: 3, opacity: 1, seed: 0, ends: 'round' },
        fill: null
      }
    })
    expect(ellipseRes.ok).toBe(true)

    const polyRes = processor.execute({
      type: 'shape.add',
      payload: {
        celId,
        shape: 'polygon',
        x: 500,
        y: 300,
        width: 100,
        height: 100,
        sides: 5,
        stroke: { brushId: 'pen', color: '#1E1E22', size: 2, opacity: 1, seed: 0, ends: 'round' },
        fill: null
      }
    })
    expect(polyRes.ok).toBe(true)

    const paths = Object.values(processor.getProject().paths)
    expect(paths).toHaveLength(3)
    expect(paths[1]!.subpaths[0]!.nodes.every((n) => n.kind === 'smooth')).toBe(true)
    expect(paths[2]!.subpaths[0]!.nodes).toHaveLength(5)

    const undoRes = processor.undo()
    expect(undoRes.ok).toBe(true)
    expect(Object.keys(processor.getProject().paths)).toHaveLength(2)
  })
})
