import { describe, expect, it } from 'vitest'
import { CommandProcessor, createEmptyProject } from '../../src/shared/commands'
import { fitPathFromPoints, flattenSubpath } from '../../src/shared/paths'

describe('Step 27: Path brush and appearance', () => {
  it('fits smooth editable path from freehand brush points and converts old stroke to path', () => {
    const project = createEmptyProject()
    const layerId = project.layerOrder[0]!
    const celId = Object.values(project.cels).find((c) => c.layerId === layerId)!.id
    const processor = new CommandProcessor(project)

    // 1. Freehand points -> fitPathFromPoints
    const rawPts = Array.from({ length: 12 }, (_, i) => ({
      x: 50 + i * 20,
      y: 100 + Math.sin(i * 0.5) * 30,
      pressure: 0.3 + (i / 11) * 0.7,
      tiltX: 0,
      tiltY: 0,
      time: i * 16
    }))
    let idCounter = 1
    const fitted = fitPathFromPoints(
      rawPts,
      { brushId: 'brush-ink', color: '#1E1E22', size: 12, opacity: 1, seed: 7, ends: 'tapered' },
      () => `00000000-0000-4000-8000-0000000000${String(idCounter++).padStart(2, '0')}`
    )
    expect(fitted.subpaths[0]!.nodes.length).toBeGreaterThanOrEqual(2)
    expect(fitted.subpaths[0]!.nodes.length).toBeLessThan(rawPts.length)
    expect(fitted.widthProfile.length).toBeGreaterThan(0)
    const flattened = flattenSubpath(fitted.subpaths[0]!, fitted.widthProfile, 'tapered')
    expect(flattened.length).toBeGreaterThan(10)

    // 2. Old stroke -> path.fromStroke -> path.appearance
    const strokeActionId = '11111111-1111-4111-8111-111111111111'
    const addRes = processor.execute({
      type: 'stroke.add',
      payload: {
        actionId: strokeActionId,
        celId,
        brushId: 'pen-gel',
        color: '#1E1E22',
        size: 8,
        opacity: 1,
        seed: 1,
        points: rawPts
      }
    })
    expect(addRes.ok).toBe(true)

    const convRes = processor.execute({
      type: 'path.fromStroke',
      payload: { celId, actionId: strokeActionId, tolerance: 3.5 }
    })
    expect(convRes.ok).toBe(true)
    expect(processor.getProject().actions[strokeActionId]!.type).toBe('path')
    expect(processor.getProject().paths[strokeActionId]).toBeDefined()

    const appRes = processor.execute({
      type: 'path.appearance',
      payload: {
        actionId: strokeActionId,
        brushId: 'brush-ink',
        size: 24,
        opacity: 0.75,
        ends: 'tapered',
        fill: '#B4233C',
        widthProfile: [
          { t: 0, factor: 0.2 },
          { t: 0.5, factor: 1.4 },
          { t: 1, factor: 0.2 }
        ]
      }
    })
    expect(appRes.ok).toBe(true)
    const updated = processor.getProject().paths[strokeActionId]!
    expect(updated.stroke!.brushId).toBe('brush-ink')
    expect(updated.stroke!.size).toBe(24)
    expect(updated.stroke!.ends).toBe('tapered')
    expect(updated.fill).toBe('#B4233C')
    expect(updated.widthProfile).toHaveLength(3)
  })
})
