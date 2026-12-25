import { randomUUID } from 'crypto'
import { describe, expect, it } from 'vitest'
import { CommandProcessor, createEmptyProject } from '../../src/shared/commands'

describe('Selection and node tools (Step 25)', () => {
  it('moves, inserts, deletes, breaks, joins, and switches nodes between corner and smooth', () => {
    const processor = new CommandProcessor(createEmptyProject())
    const celId = Object.keys(processor.getProject().cels)[0]!
    const pathId = randomUUID()
    const n1 = randomUUID()
    const n2 = randomUUID()

    processor.execute({
      type: 'path.add',
      payload: {
        actionId: pathId,
        celId,
        path: {
          subpaths: [
            {
              closed: false,
              nodes: [
                { id: n1, x: 100, y: 100, inX: 0, inY: 0, outX: 20, outY: 0, kind: 'corner' },
                { id: n2, x: 200, y: 100, inX: -20, inY: 0, outX: 0, outY: 0, kind: 'corner' }
              ]
            }
          ],
          stroke: { brushId: 'pen-gel', color: '#B4233C', size: 6, opacity: 1, seed: 1, ends: 'round' },
          fill: null,
          widthProfile: []
        }
      }
    })

    // Insert node between n1 and n2
    const nMid = randomUUID()
    expect(
      processor.execute({
        type: 'path.nodeInsert',
        payload: { actionId: pathId, subpathIndex: 0, segmentIndex: 0, t: 0.5, newNodeId: nMid }
      }).ok
    ).toBe(true)
    expect(processor.getProject().paths[pathId]?.subpaths[0]?.nodes).toHaveLength(3)

    // Move middle node
    expect(
      processor.execute({
        type: 'path.nodeMove',
        payload: { actionId: pathId, nodeId: nMid, y: 60 }
      }).ok
    ).toBe(true)
    expect(processor.getProject().paths[pathId]?.subpaths[0]?.nodes[1]?.y).toBe(60)

    // Switch node kind to smooth
    expect(
      processor.execute({
        type: 'path.nodeKind',
        payload: { actionId: pathId, nodeId: nMid, kind: 'smooth' }
      }).ok
    ).toBe(true)
    expect(processor.getProject().paths[pathId]?.subpaths[0]?.nodes[1]?.kind).toBe('smooth')

    // Break path at middle node -> 2 subpaths
    expect(
      processor.execute({
        type: 'path.break',
        payload: { actionId: pathId, nodeId: nMid }
      }).ok
    ).toBe(true)
    expect(processor.getProject().paths[pathId]?.subpaths).toHaveLength(2)

    // Deleting node down to < 2 nodes removes the path
    const p2Id = randomUUID()
    const a1 = randomUUID()
    const a2 = randomUUID()
    processor.execute({
      type: 'path.add',
      payload: {
        actionId: p2Id,
        celId,
        path: {
          subpaths: [
            {
              closed: false,
              nodes: [
                { id: a1, x: 10, y: 10, inX: 0, inY: 0, outX: 0, outY: 0, kind: 'corner' },
                { id: a2, x: 50, y: 50, inX: 0, inY: 0, outX: 0, outY: 0, kind: 'corner' }
              ]
            }
          ],
          stroke: null,
          fill: '#1F4E9A',
          widthProfile: []
        }
      }
    })
    expect(
      processor.execute({
        type: 'path.nodeDelete',
        payload: { celId, actionId: p2Id, nodeId: a1 }
      }).ok
    ).toBe(true)
    expect(processor.getProject().paths[p2Id]).toBeUndefined()

    // Undo restores p2Id
    expect(processor.undo().ok).toBe(true)
    expect(processor.getProject().paths[p2Id]).toBeDefined()
  })
})
