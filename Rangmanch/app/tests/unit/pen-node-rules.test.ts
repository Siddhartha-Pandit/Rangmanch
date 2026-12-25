import { describe, expect, it } from 'vitest'
import { CommandProcessor, createEmptyProject } from '../../src/shared/commands'
import {
  evalCubicBezier,
  findNearestNodeSnap,
  findNearestSegmentHit
} from '../../src/shared/paths'
import { extractPlanarRegions } from '../../src/shared/vectorOps'

describe('Pen and Node tool rules (snapping, merging, branching, delete)', () => {
  const nId = (n: number): string => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`

  it('snaps to nearby nodes and segments, and merges end nodes (same path closes, two paths adopt target style)', () => {
    const project = createEmptyProject()
    const layerId = project.layerOrder[0]!
    const celId = Object.values(project.cels).find((c) => c.layerId === layerId)!.id
    const processor = new CommandProcessor(project)

    const idA = '11111111-1111-4111-8111-111111111111'
    const idB = '22222222-2222-4222-8222-222222222222'

    expect(
      processor.execute({
        type: 'path.add',
        payload: {
          actionId: idA,
          celId,
          path: {
            subpaths: [
              {
                closed: false,
                nodes: [
                  { id: nId(1), x: 100, y: 100, inX: 0, inY: 0, outX: 0, outY: 0, kind: 'corner' },
                  { id: nId(2), x: 200, y: 100, inX: 0, inY: 0, outX: 0, outY: 0, kind: 'corner' }
                ]
              }
            ],
            stroke: { brushId: 'pen-gel', color: '#B4233C', size: 12, opacity: 1, seed: 1, ends: 'round' },
            fill: null,
            widthProfile: []
          }
        }
      }).ok
    ).toBe(true)

    expect(
      processor.execute({
        type: 'path.add',
        payload: {
          actionId: idB,
          celId,
          path: {
            subpaths: [
              {
                closed: false,
                nodes: [
                  { id: nId(3), x: 205, y: 102, inX: 0, inY: 0, outX: 0, outY: 0, kind: 'corner' },
                  { id: nId(4), x: 300, y: 150, inX: 0, inY: 0, outX: 0, outY: 0, kind: 'corner' }
                ]
              }
            ],
            stroke: { brushId: 'brush-ink', color: '#1F4E9A', size: 4, opacity: 0.8, seed: 2, ends: 'tapered' },
            fill: null,
            widthProfile: []
          }
        }
      }).ok
    ).toBe(true)

    // Snapping within 8px
    const items = [
      { actionId: idA, path: processor.getProject().paths[idA]! },
      { actionId: idB, path: processor.getProject().paths[idB]! }
    ]
    const snap = findNearestNodeSnap(items, 104, 103, 8)
    expect(snap?.node.id).toBe(nId(1))
    expect(snap?.isEndpoint).toBe(true)

    const segHit = findNearestSegmentHit(items, 150, 102, 8)
    expect(segHit?.actionId).toBe(idA)
    expect(segHit?.segmentIndex).toBe(0)

    // Dragging end node of idA onto end node of idB merges into idB and takes idB's style
    const mergeRes = processor.execute({
      type: 'path.mergeEndNodes',
      payload: {
        celId,
        draggedActionId: idA,
        draggedNodeId: nId(2),
        targetActionId: idB,
        targetNodeId: nId(3)
      }
    })
    expect(mergeRes.ok).toBe(true)
    expect(processor.getProject().paths[idA]).toBeUndefined()
    const merged = processor.getProject().paths[idB]!
    expect(merged.stroke!.color).toBe('#1F4E9A')
    expect(merged.stroke!.size).toBe(4)
    expect(merged.subpaths[0]!.nodes).toHaveLength(3)

    // Dragging end node of merged open path onto its other end closes it with 1 node at seam
    const closeRes = processor.execute({
      type: 'path.mergeEndNodes',
      payload: {
        celId,
        draggedActionId: idB,
        draggedNodeId: merged.subpaths[0]!.nodes[2]!.id,
        targetActionId: idB,
        targetNodeId: merged.subpaths[0]!.nodes[0]!.id
      }
    })
    expect(closeRes.ok).toBe(true)
    expect(processor.getProject().paths[idB]!.subpaths[0]!.closed).toBe(true)
    expect(processor.getProject().paths[idB]!.subpaths[0]!.nodes).toHaveLength(2)
  })

  it('handles delete node (keeping curve shape), delete segment (leaving A-B and C-D), break, whole-path delete, and closed-shape fill removal with undo', () => {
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
                  { id: nId(2), x: 200, y: 120, inX: -30, inY: 0, outX: 30, outY: 0, kind: 'smooth' },
                  { id: nId(3), x: 300, y: 200, inX: 0, inY: 0, outX: 0, outY: 0, kind: 'corner' },
                  { id: nId(4), x: 400, y: 200, inX: 0, inY: 0, outX: 0, outY: 0, kind: 'corner' }
                ]
              }
            ],
            stroke: { brushId: 'pen-gel', color: '#1E1E22', size: 4, opacity: 1, seed: 1, ends: 'round' },
            fill: null,
            widthProfile: []
          }
        }
      }).ok
    ).toBe(true)

    // 1. Delete B -> A joins C and curve keeps shape (mid-point arches upward toward y=120)
    expect(
      processor.execute({
        type: 'path.nodeDelete',
        payload: { celId, actionId: lineId, nodeId: nId(2) }
      }).ok
    ).toBe(true)
    const afterDelB = processor.getProject().paths[lineId]!.subpaths[0]!
    expect(afterDelB.nodes.map((n) => n.id)).toEqual([nId(1), nId(3), nId(4)])
    const midY = evalCubicBezier(
      afterDelB.nodes[0]!.y,
      afterDelB.nodes[0]!.y + afterDelB.nodes[0]!.outY,
      afterDelB.nodes[1]!.y + afterDelB.nodes[1]!.inY,
      afterDelB.nodes[1]!.y,
      0.5
    )
    expect(midY).toBeLessThan(180)
    expect(processor.undo().ok).toBe(true)

    // 2. Delete segment between B and C -> leaves A-B and C-D
    expect(
      processor.execute({
        type: 'path.segmentDelete',
        payload: { celId, actionId: lineId, subpathIndex: 0, segmentIndex: 1 }
      }).ok
    ).toBe(true)
    const afterSegDel = processor.getProject().paths[lineId]!.subpaths
    expect(afterSegDel).toHaveLength(2)
    expect(afterSegDel[0]!.nodes.map((n) => n.id)).toEqual([nId(1), nId(2)])
    expect(afterSegDel[1]!.nodes.map((n) => n.id)).toEqual([nId(3), nId(4)])
    expect(processor.undo().ok).toBe(true)

    // 3. Break at B -> cut at B, nothing disappears
    expect(
      processor.execute({
        type: 'path.break',
        payload: { actionId: lineId, nodeId: nId(2) }
      }).ok
    ).toBe(true)
    const afterBreak = processor.getProject().paths[lineId]!.subpaths
    expect(afterBreak).toHaveLength(2)
    expect(afterBreak[0]!.nodes.map((n) => n.id)).toEqual([nId(1), nId(2)])
    expect(afterBreak[1]!.nodes.map((n) => n.id)).toEqual([nId(2), nId(3), nId(4)])
    expect(processor.undo().ok).toBe(true)

    // 4. Whole line delete -> everything goes, undo restores
    expect(
      processor.execute({
        type: 'path.delete',
        payload: { celId, actionId: lineId }
      }).ok
    ).toBe(true)
    expect(processor.getProject().paths[lineId]).toBeUndefined()
    expect(processor.undo().ok).toBe(true)
    expect(processor.getProject().paths[lineId]).toBeDefined()

    // 5. Closed shape segment delete opens shape and removes fill
    const rectId = '44444444-4444-4444-8444-444444444444'
    expect(
      processor.execute({
        type: 'shape.add',
        payload: {
          actionId: rectId,
          celId,
          shape: 'rectangle',
          x: 50,
          y: 50,
          width: 100,
          height: 100,
          stroke: { brushId: 'pen-gel', color: '#1E1E22', size: 4, opacity: 1, seed: 1, ends: 'round' },
          fill: '#B4233C'
        }
      }).ok
    ).toBe(true)
    expect(
      processor.execute({
        type: 'path.segmentDelete',
        payload: { celId, actionId: rectId, subpathIndex: 0, segmentIndex: 0 }
      }).ok
    ).toBe(true)
    const opened = processor.getProject().paths[rectId]!
    expect(opened.subpaths[0]!.closed).toBe(false)
    expect(opened.fill).toBeNull()
  })

  it('encloses two regions when a branch A -> O -> B connects two nodes on closed shape ABCD', () => {
    const project = createEmptyProject()
    const layerId = project.layerOrder[0]!
    const celId = Object.values(project.cels).find((c) => c.layerId === layerId)!.id
    const processor = new CommandProcessor(project)

    const abcdId = '55555555-5555-4555-8555-555555555555'
    const branchId = '66666666-6666-4666-8666-666666666666'
    const stroke = { brushId: 'pen-gel', color: '#1E1E22', size: 4, opacity: 1, seed: 1, ends: 'round' as const }

    // Closed ABCD: (100,100) -> (300,100) -> (300,300) -> (100,300)
    expect(
      processor.execute({
        type: 'shape.add',
        payload: { actionId: abcdId, celId, shape: 'rectangle', x: 100, y: 100, width: 200, height: 200, stroke, fill: null }
      }).ok
    ).toBe(true)

    // Branch starting at A(100,100) -> O(200,200) -> ending at B(300,100)
    expect(
      processor.execute({
        type: 'path.add',
        payload: {
          actionId: branchId,
          celId,
          path: {
            subpaths: [
              {
                closed: false,
                nodes: [
                  { id: nId(10), x: 100, y: 100, inX: 0, inY: 0, outX: 0, outY: 0, kind: 'corner' },
                  { id: nId(11), x: 200, y: 200, inX: 0, inY: 0, outX: 0, outY: 0, kind: 'corner' },
                  { id: nId(12), x: 300, y: 100, inX: 0, inY: 0, outX: 0, outY: 0, kind: 'corner' }
                ]
              }
            ],
            stroke,
            fill: null,
            widthProfile: []
          }
        }
      }).ok
    ).toBe(true)

    const regions = extractPlanarRegions([
      { actionId: abcdId, path: processor.getProject().paths[abcdId]! },
      { actionId: branchId, path: processor.getProject().paths[branchId]! }
    ])
    expect(regions).toHaveLength(2)
  })
})
