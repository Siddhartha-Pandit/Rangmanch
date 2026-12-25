import { describe, expect, it } from 'vitest'
import { CommandProcessor, createEmptyProject } from '../../src/shared/commands'
import { createRectPath } from '../../src/shared/paths'
import { booleanOpPaths, extractPlanarRegions, pointInPolygon } from '../../src/shared/vectorOps'

describe('Step 28: Shape builder, Live paint, and Pathfinder', () => {
  it('computes unite, subtract, intersect, exclude, and divide on overlapping paths', () => {
    let seq = 1
    const makeId = (): string => `00000000-0000-4000-8000-00000000${String(seq++).padStart(4, '0')}`
    const stroke = { brushId: 'pen-gel', color: '#1E1E22', size: 2, opacity: 1, seed: 1, ends: 'round' as const }
    const rectA = createRectPath(0, 0, 100, 100, stroke, '#B4233C', makeId)
    const rectB = createRectPath(50, 0, 100, 100, stroke, '#1F4E9A', makeId)

    const united = booleanOpPaths('unite', rectA, rectB, makeId)
    expect(united).toHaveLength(1)
    expect(united[0]!.subpaths[0]!.closed).toBe(true)

    const intersected = booleanOpPaths('intersect', rectA, rectB, makeId)
    expect(intersected).toHaveLength(1)
    const xs = intersected[0]!.subpaths[0]!.nodes.map((n) => n.x)
    expect(Math.min(...xs)).toBeCloseTo(50, 0)
    expect(Math.max(...xs)).toBeCloseTo(100, 0)

    const subtracted = booleanOpPaths('subtract', rectA, rectB, makeId)
    expect(subtracted).toHaveLength(1)
    const subXs = subtracted[0]!.subpaths[0]!.nodes.map((n) => n.x)
    expect(Math.min(...subXs)).toBeCloseTo(0, 0)
    expect(Math.max(...subXs)).toBeCloseTo(50, 0)

    const excluded = booleanOpPaths('exclude', rectA, rectB, makeId)
    expect(excluded).toHaveLength(1)
    expect(excluded[0]!.subpaths).toHaveLength(2)

    const divided = booleanOpPaths('divide', rectA, rectB, makeId)
    expect(divided).toHaveLength(3)
  })

  it('supports shapeBuilder.apply, regionFill.add, and path.pathfinder commands with undo', () => {
    const project = createEmptyProject()
    const layerId = project.layerOrder[0]!
    const celId = Object.values(project.cels).find((c) => c.layerId === layerId)!.id
    const processor = new CommandProcessor(project)

    const idA = '11111111-1111-4111-8111-111111111111'
    const idB = '22222222-2222-4222-8222-222222222222'
    const stroke = { brushId: 'pen-gel', color: '#1E1E22', size: 2, opacity: 1, seed: 1, ends: 'round' as const }

    expect(
      processor.execute({
        type: 'shape.add',
        payload: { actionId: idA, celId, shape: 'rectangle', x: 100, y: 100, width: 100, height: 100, stroke, fill: null }
      }).ok
    ).toBe(true)
    expect(
      processor.execute({
        type: 'shape.add',
        payload: { actionId: idB, celId, shape: 'rectangle', x: 150, y: 100, width: 100, height: 100, stroke, fill: null }
      }).ok
    ).toBe(true)

    // Live paint bucket fill in overlap region (175, 150)
    const regions = extractPlanarRegions([
      { actionId: idA, path: processor.getProject().paths[idA]! },
      { actionId: idB, path: processor.getProject().paths[idB]! }
    ])
    expect(regions).toHaveLength(3)
    const overlap = regions.find((r) => pointInPolygon({ x: 175, y: 150 }, r.polygon))!
    expect(overlap.sourcePathIds).toContain(idA)
    expect(overlap.sourcePathIds).toContain(idB)

    const rfRes = processor.execute({
      type: 'regionFill.add',
      payload: { pathIds: overlap.sourcePathIds, x: 175, y: 150, color: '#B4233C' }
    })
    expect(rfRes.ok).toBe(true)
    expect(Object.keys(processor.getProject().regionFills)).toHaveLength(1)

    // Shape builder merge left + overlap
    const sbRes = processor.execute({
      type: 'shapeBuilder.apply',
      payload: {
        celId,
        mode: 'merge',
        points: [
          { x: 120, y: 150 },
          { x: 175, y: 150 }
        ],
        color: '#1F4E9A'
      }
    })
    expect(sbRes.ok).toBe(true)
    expect(processor.undo().ok).toBe(true)

    // Pathfinder unite
    const pfRes = processor.execute({
      type: 'path.pathfinder',
      payload: { celId, actionIdA: idA, actionIdB: idB, op: 'unite' }
    })
    expect(pfRes.ok).toBe(true)
    expect(Object.keys(processor.getProject().paths)).toHaveLength(1)
  })
})
