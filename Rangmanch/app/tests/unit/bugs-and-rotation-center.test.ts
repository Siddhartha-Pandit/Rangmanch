import { describe, expect, it } from 'vitest'
import { parseRgmArchive, serializeRgmArchive } from '../../src/main/rgm/archive'
import { CommandProcessor, createEmptyProject } from '../../src/shared/commands'
import { bendSegmentInSubpath, getPathBounds, hitTestPath, transformPathData } from '../../src/shared/paths'
import type { PathData } from '../../src/shared/schema'

describe('Bug reproductions & Movable Rotation Center', () => {
  it('BUG 2: getPathBounds includes curve bulge and stroke thickness after bending a segment', () => {
    const line: PathData = {
      subpaths: [
        {
          closed: false,
          nodes: [
            { id: '00000000-0000-4000-8000-000000000001', x: 100, y: 200, inX: 0, inY: 0, outX: 0, outY: 0, kind: 'corner' },
            { id: '00000000-0000-4000-8000-000000000002', x: 300, y: 200, inX: 0, inY: 0, outX: 0, outY: 0, kind: 'corner' }
          ]
        }
      ],
      stroke: { brushId: 'pen-gel', color: '#000000', size: 20, opacity: 1, seed: 1, ends: 'round' },
      fill: null,
      widthProfile: []
    }

    const bentSp = bendSegmentInSubpath(line.subpaths[0]!, 0, 0.5, 0, -80)
    const bentPath: PathData = { ...line, subpaths: [bentSp] }
    const bounds = getPathBounds(bentPath)

    // Curve bulged upward to ~120 and stroke is 20px (half = 10px), so minY must be <= 115
    expect(bounds.minY).toBeLessThan(120)
    expect(bounds.minX).toBeLessThanOrEqual(90)
    expect(bounds.maxX).toBeGreaterThanOrEqual(310)

    // Hit-testing on the bent curve peak (200, 120) must succeed
    expect(hitTestPath(bentPath, 200, 122, 4)).toBe(true)
  })

  it('FEATURE: movable rotation center moves with object, rotates around custom pivot, supports undo/redo, and survives .rgm save/reopen', () => {
    const project = createEmptyProject()
    const layerId = project.layerOrder[0]!
    const celId = Object.values(project.cels).find((c) => c.layerId === layerId)!.id
    const processor = new CommandProcessor(project)

    const rectId = '11111111-1111-4111-8111-111111111111'
    const stroke = { brushId: 'pen-gel', color: '#000000', size: 4, opacity: 1, seed: 1, ends: 'round' as const }
    expect(
      processor.execute({
        type: 'shape.add',
        payload: { actionId: rectId, celId, shape: 'rectangle', x: 100, y: 100, width: 100, height: 100, stroke, fill: null }
      }).ok
    ).toBe(true)

    // Set rotation center to top-left corner (100, 100)
    expect(
      processor.execute({
        type: 'path.setRotationCenter',
        payload: { actionIds: [rectId], x: 100, y: 100 }
      }).ok
    ).toBe(true)
    expect(processor.getProject().paths[rectId]!.rotationCenter).toEqual({ x: 100, y: 100 })

    // Rotate 90 degrees around (100, 100): corner (100, 100) stays at (100, 100), (200, 100) moves to (100, 200)
    expect(
      processor.execute({
        type: 'path.rotateAroundCenter',
        payload: { actionIds: [rectId], rotationDeg: 90 }
      }).ok
    ).toBe(true)
    const rotated = processor.getProject().paths[rectId]!
    expect(rotated.subpaths[0]!.nodes[0]!.x).toBeCloseTo(100, 1)
    expect(rotated.subpaths[0]!.nodes[0]!.y).toBeCloseTo(100, 1)
    expect(rotated.subpaths[0]!.nodes[1]!.x).toBeCloseTo(100, 1)
    expect(rotated.subpaths[0]!.nodes[1]!.y).toBeCloseTo(200, 1)

    // Undo & redo rotation
    expect(processor.undo().ok).toBe(true)
    expect(processor.getProject().paths[rectId]!.subpaths[0]!.nodes[1]!.x).toBeCloseTo(200, 1)
    expect(processor.redo().ok).toBe(true)
    expect(processor.getProject().paths[rectId]!.subpaths[0]!.nodes[1]!.y).toBeCloseTo(200, 1)

    // Moving the object moves its rotation center too
    const moved = transformPathData(processor.getProject().paths[rectId]!, { dx: 50, dy: 25 })
    expect(moved.rotationCenter!.x).toBeCloseTo(150, 1)
    expect(moved.rotationCenter!.y).toBeCloseTo(125, 1)

    // Survives .rgm save & reopen
    const saved = serializeRgmArchive(processor.getProject())
    const reopened = parseRgmArchive(saved)
    expect(reopened.ok).toBe(true)
    if (reopened.ok) {
      expect(reopened.project.paths[rectId]!.rotationCenter).toEqual({ x: 100, y: 100 })
    }

    // Reset rotation center to null
    expect(
      processor.execute({
        type: 'path.setRotationCenter',
        payload: { actionIds: [rectId], x: null, y: null }
      }).ok
    ).toBe(true)
    expect(processor.getProject().paths[rectId]!.rotationCenter).toBeNull()
  })
})
