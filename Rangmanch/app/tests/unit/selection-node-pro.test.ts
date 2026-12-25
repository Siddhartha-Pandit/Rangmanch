import { describe, expect, it } from 'vitest'
import { parseRgmArchive, serializeRgmArchive } from '../../src/main/rgm/archive'
import { CommandProcessor, createEmptyProject } from '../../src/shared/commands'
import { evalCubicBezier, findNeighboringSegments } from '../../src/shared/paths'

describe('Selection (V) and Node (A) Pro tools', () => {
  const nId = (n: number): string => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`

  it('supports object duplicate, paste, group/ungroup, reorder, lock/hide, and .rgm save/reopen with undo/redo', () => {
    const project = createEmptyProject()
    const layerId = project.layerOrder[0]!
    const celId = Object.values(project.cels).find((c) => c.layerId === layerId)!.id
    const processor = new CommandProcessor(project)

    const idA = '11111111-1111-4111-8111-111111111111'
    const idB = '22222222-2222-4222-8222-222222222222'
    const stroke = { brushId: 'pen-gel', color: '#000000', size: 4, opacity: 1, seed: 1, ends: 'round' as const }

    expect(
      processor.execute({
        type: 'shape.add',
        payload: { actionId: idA, celId, shape: 'rectangle', x: 100, y: 100, width: 80, height: 60, stroke, fill: null }
      }).ok
    ).toBe(true)
    expect(
      processor.execute({
        type: 'shape.add',
        payload: { actionId: idB, celId, shape: 'ellipse', x: 240, y: 100, width: 80, height: 60, stroke, fill: '#B4233C' }
      }).ok
    ).toBe(true)

    // Group & Ungroup
    expect(processor.execute({ type: 'path.group', payload: { actionIds: [idA, idB] } }).ok).toBe(true)
    expect(processor.getProject().paths[idA]!.groupId).toBe(processor.getProject().paths[idB]!.groupId)
    expect(processor.execute({ type: 'path.ungroup', payload: { actionIds: [idA, idB] } }).ok).toBe(true)
    expect(processor.getProject().paths[idA]!.groupId).toBeNull()

    // Reorder (bring idA to front)
    expect(processor.execute({ type: 'path.reorder', payload: { celId, actionIds: [idA], position: 'front' } }).ok).toBe(true)
    expect(processor.getProject().cels[celId]!.actionIds.slice(-1)[0]).toBe(idA)

    // Duplicate & DeleteMany
    expect(processor.execute({ type: 'path.duplicate', payload: { celId, actionIds: [idA], dx: 25, dy: 15 } }).ok).toBe(true)
    expect(Object.keys(processor.getProject().paths)).toHaveLength(3)
    expect(processor.undo().ok).toBe(true)
    expect(Object.keys(processor.getProject().paths)).toHaveLength(2)
    expect(processor.redo().ok).toBe(true)
    expect(Object.keys(processor.getProject().paths)).toHaveLength(3)

    // Lock & Hide survive .rgm save & reopen
    expect(processor.execute({ type: 'path.setFlags', payload: { actionIds: [idB], locked: true, hidden: true } }).ok).toBe(true)
    const saved = serializeRgmArchive(processor.getProject())
    const reopened = parseRgmArchive(saved)
    expect(reopened.ok).toBe(true)
    if (reopened.ok) {
      expect(reopened.project.paths[idB]!.locked).toBe(true)
      expect(reopened.project.paths[idB]!.hidden).toBe(true)
    }
  })

  it('supports multi-node move, add node between neighboring nodes (disabled when non-neighbor), and bending straight segments into curves', () => {
    const project = createEmptyProject()
    const layerId = project.layerOrder[0]!
    const celId = Object.values(project.cels).find((c) => c.layerId === layerId)!.id
    const processor = new CommandProcessor(project)

    const lineId = '33333333-3333-4333-8333-333333333333'
    expect(
      processor.execute({
        type: 'path.add',
        payload: {
          actionId: lineId,
          celId,
          path: {
            subpaths: [
              {
                closed: false,
                nodes: [
                  { id: nId(1), x: 100, y: 200, inX: 0, inY: 0, outX: 0, outY: 0, kind: 'corner' },
                  { id: nId(2), x: 200, y: 200, inX: 0, inY: 0, outX: 0, outY: 0, kind: 'corner' },
                  { id: nId(3), x: 300, y: 200, inX: 0, inY: 0, outX: 0, outY: 0, kind: 'corner' }
                ]
              }
            ],
            stroke: { brushId: 'pen-gel', color: '#000000', size: 4, opacity: 1, seed: 1, ends: 'round' },
            fill: null,
            widthProfile: []
          }
        }
      }).ok
    ).toBe(true)

    // Non-neighboring nodes (1 and 3) -> disabled / error
    const sp = processor.getProject().paths[lineId]!.subpaths[0]!
    expect(findNeighboringSegments(sp, new Set([nId(1), nId(3)]))).toHaveLength(0)
    expect(
      processor.execute({
        type: 'path.insertBetweenSelected',
        payload: { actionId: lineId, nodeIds: [nId(1), nId(3)] }
      }).ok
    ).toBe(false)

    // Neighboring nodes (1, 2, 3) -> inserts midpoint in each segment (1-2 and 2-3 => 5 nodes total)
    expect(
      processor.execute({
        type: 'path.insertBetweenSelected',
        payload: { actionId: lineId, nodeIds: [nId(1), nId(2), nId(3)] }
      }).ok
    ).toBe(true)
    expect(processor.getProject().paths[lineId]!.subpaths[0]!.nodes).toHaveLength(5)
    expect(processor.undo().ok).toBe(true)
    expect(processor.getProject().paths[lineId]!.subpaths[0]!.nodes).toHaveLength(3)

    // Multi-node move (1 and 2 move together by +10, -5)
    expect(
      processor.execute({
        type: 'path.nodesMove',
        payload: { actionId: lineId, nodeIds: [nId(1), nId(2)], dx: 10, dy: -5 }
      }).ok
    ).toBe(true)
    const moved = processor.getProject().paths[lineId]!.subpaths[0]!.nodes
    expect(moved[0]!.x).toBe(110)
    expect(moved[1]!.x).toBe(210)
    expect(moved[2]!.x).toBe(300)

    // Bend straight segment 0 at t=0.5 by dy=-40 -> endpoints stay still, handles curve upward
    expect(
      processor.execute({
        type: 'path.segmentBend',
        payload: { actionId: lineId, subpathIndex: 0, segmentIndex: 0, t: 0.5, dx: 0, dy: -40 }
      }).ok
    ).toBe(true)
    const bent = processor.getProject().paths[lineId]!.subpaths[0]!.nodes
    expect(bent[0]!.y).toBe(195)
    expect(bent[1]!.y).toBe(195)
    const midY = evalCubicBezier(bent[0]!.y, bent[0]!.y + bent[0]!.outY, bent[1]!.y + bent[1]!.inY, bent[1]!.y, 0.5)
    expect(midY).toBeCloseTo(155, 0)

    // Make straight resets handles back to 0
    expect(
      processor.execute({
        type: 'path.segmentKind',
        payload: { actionId: lineId, subpathIndex: 0, segmentIndex: 0, kind: 'straight' }
      }).ok
    ).toBe(true)
    const straight = processor.getProject().paths[lineId]!.subpaths[0]!.nodes
    expect(straight[0]!.outY).toBe(0)
    expect(straight[1]!.inY).toBe(0)
  })
})
