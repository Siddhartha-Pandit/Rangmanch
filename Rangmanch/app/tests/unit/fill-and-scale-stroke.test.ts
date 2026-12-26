import { describe, expect, it } from 'vitest'
import { mkdtempSync, readFileSync, rmSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { CommandProcessor, createEmptyProject } from '../../src/shared/commands'
import {
  createEllipsePath,
  createPolygonPath,
  createRectPath,
  getPathBounds,
  pointInPathFill,
  transformPathData
} from '../../src/shared/paths'
import { extractPlanarRegions } from '../../src/shared/vectorOps'
import { parseRgmArchive, serializeRgmArchive } from '../../src/main/rgm/archive'
import { buildProjectSvg } from '../../src/main/export/exporter'
import type { PathData } from '../../src/shared/schema'

function makeStarPath(cx: number, cy: number, rOuter: number, rInner: number, points = 5): PathData {
  const nodes = []
  for (let i = 0; i < points * 2; i++) {
    const ang = (i * Math.PI) / points - Math.PI / 2
    const r = i % 2 === 0 ? rOuter : rInner
    nodes.push({
      id: `star-${i}`,
      x: cx + Math.cos(ang) * r,
      y: cy + Math.sin(ang) * r,
      inX: 0,
      inY: 0,
      outX: 0,
      outY: 0,
      kind: 'corner' as const
    })
  }
  return {
    subpaths: [{ closed: true, nodes }],
    stroke: { brushId: 'pen-gel', color: '#000000', size: 10, opacity: 1, seed: 1, ends: 'round' },
    fill: '#000000',
    widthProfile: []
  }
}

function makeFreehandPath(): PathData {
  return {
    subpaths: [
      {
        closed: true,
        nodes: [
          { id: 'f1', x: 200, y: 200, inX: -20, inY: 10, outX: 30, outY: -20, kind: 'smooth' },
          { id: 'f2', x: 340, y: 210, inX: -15, inY: -25, outX: 20, outY: 30, kind: 'smooth' },
          { id: 'f3', x: 310, y: 340, inX: 25, inY: -10, outX: -30, outY: 15, kind: 'smooth' },
          { id: 'f4', x: 190, y: 310, inX: 15, inY: 25, outX: -10, outY: -25, kind: 'smooth' }
        ]
      }
    ],
    stroke: { brushId: 'pen-gel', color: '#000000', size: 10, opacity: 1, seed: 1, ends: 'round' },
    fill: '#000000',
    widthProfile: []
  }
}

describe('Path fill, Scale stroke width, and transforms across shapes', () => {
  it('keeps fill attached to square, circle, star, and freehand at 10%, 50%, 100%, 400%, rotation, node edit, undo, .rgm reopen, and SVG export', async () => {
    const stroke = { brushId: 'pen-gel', color: '#000000', size: 10, opacity: 1, seed: 1, ends: 'round' as const }
    const mkId = () => globalThis.crypto.randomUUID()

    const square = createRectPath(100, 100, 200, 200, stroke, '#000000', mkId)
    const circle = createEllipsePath(400, 100, 200, 200, stroke, '#000000', mkId)
    const star = makeStarPath(800, 200, 100, 45, 5)
    const freehand = makeFreehandPath()

    const shapes: Array<{ name: string; path: PathData; interior: { x: number; y: number } }> = [
      { name: 'square', path: square, interior: { x: 200, y: 200 } },
      { name: 'circle', path: circle, interior: { x: 500, y: 200 } },
      { name: 'star', path: star, interior: { x: 800, y: 200 } },
      { name: 'freehand', path: freehand, interior: { x: 260, y: 265 } }
    ]

    for (const s of shapes) {
      expect(pointInPathFill(s.path, s.interior.x, s.interior.y)).toBe(true)
      expect(pointInPathFill(s.path, 5, 5)).toBe(false)

      // Scale at 10%, 50%, 100%, 400% with scaleStrokeWidth: true (default) vs false
      for (const factor of [0.1, 0.5, 1, 4]) {
        const scaledWithWidth = transformPathData(s.path, {
          scaleX: factor,
          scaleY: factor,
          pivotX: s.interior.x,
          pivotY: s.interior.y,
          scaleStrokeWidth: true
        })
        expect(scaledWithWidth.fill).toBe('#000000')
        expect(pointInPathFill(scaledWithWidth, s.interior.x, s.interior.y)).toBe(true)
        expect(scaledWithWidth.stroke?.size).toBeCloseTo(Math.max(0.5, 10 * factor), 1)

        const scaledFixedWidth = transformPathData(s.path, {
          scaleX: factor,
          scaleY: factor,
          pivotX: s.interior.x,
          pivotY: s.interior.y,
          scaleStrokeWidth: false
        })
        expect(scaledFixedWidth.stroke?.size).toBe(10)
      }

      // Rotation preserves fill & interior
      const rotated = transformPathData(s.path, {
        rotationDeg: 45,
        pivotX: s.interior.x,
        pivotY: s.interior.y
      })
      expect(rotated.fill).toBe('#000000')
      expect(pointInPathFill(rotated, s.interior.x, s.interior.y)).toBe(true)
    }

    // CommandProcessor undo, .rgm save/reopen, and SVG export
    const project = createEmptyProject({ name: 'FillCheck', width: 1280, height: 720, background: '#FFFFFF' })
    const proc = new CommandProcessor(project)
    const celId = Object.keys(project.cels)[0]!
    const actionId = globalThis.crypto.randomUUID()
    expect(
      proc.execute({
        type: 'path.add',
        payload: { actionId, celId, path: square }
      }).ok
    ).toBe(true)

    // Scale down to 10% via path.transform (scaleStrokeWidth defaults to true)
    expect(
      proc.execute({
        type: 'path.transform',
        payload: { actionIds: [actionId], scaleX: 0.1, scaleY: 0.1 }
      }).ok
    ).toBe(true)
    expect(proc.getProject().paths[actionId]?.stroke?.size).toBeCloseTo(1, 1)
    expect(proc.getProject().paths[actionId]?.fill).toBe('#000000')
    const b10 = getPathBounds(proc.getProject().paths[actionId]!)
    expect(b10.maxX - b10.minX).toBeCloseTo(21, 0)

    // Node edit preserves fill
    const nodeId = proc.getProject().paths[actionId]!.subpaths[0]!.nodes[0]!.id
    expect(
      proc.execute({
        type: 'path.nodeMove',
        payload: { actionId, nodeId, x: b10.minX - 15, y: b10.minY - 15 }
      }).ok
    ).toBe(true)
    expect(proc.getProject().paths[actionId]?.fill).toBe('#000000')

    // Undo restores node & scale
    expect(proc.undo().ok).toBe(true)
    expect(proc.undo().ok).toBe(true)
    expect(proc.getProject().paths[actionId]?.stroke?.size).toBe(10)

    // Live paint regions recalculate after path transform
    const sqA = createRectPath(100, 100, 120, 120, stroke, null, mkId)
    const sqB = createPolygonPath(160, 100, 120, 120, 6, stroke, null, mkId)
    const regionsBefore = extractPlanarRegions([
      { actionId: 'a', path: sqA },
      { actionId: 'b', path: sqB }
    ])
    const sqAScaled = transformPathData(sqA, { scaleX: 0.5, scaleY: 0.5 })
    const regionsAfter = extractPlanarRegions([
      { actionId: 'a', path: sqAScaled },
      { actionId: 'b', path: sqB }
    ])
    expect(regionsBefore.length).toBeGreaterThan(0)
    expect(regionsAfter.length).toBeGreaterThan(0)
    expect(regionsAfter).not.toEqual(regionsBefore)

    // Save/reopen .rgm and SVG export
    const bytes = serializeRgmArchive(proc.getProject())
    const parsed = parseRgmArchive(bytes)
    expect(parsed.ok).toBe(true)
    if (parsed.ok) {
      expect(parsed.project.paths[actionId]?.fill).toBe('#000000')
      const svgText = buildProjectSvg(parsed.project, 1)
      expect(svgText).toContain('fill="#000000"')
      expect(svgText).toContain('fill-rule="evenodd"')
    }
  })
})
