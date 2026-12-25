import { describe, expect, it } from 'vitest'
import { parseRgmArchive, serializeRgmArchive } from '../../src/main/rgm/archive'
import { CommandProcessor, createEmptyProject } from '../../src/shared/commands'
import {
  createRectPath,
  getOrientedPathsBounds,
  getSelectionBoxGroups,
  transformPathData
} from '../../src/shared/paths'
import {
  DEFAULT_SHORTCUT_MAP,
  findDuplicateShortcuts,
  formatShortcutForPlatform,
  matchesShortcutEvent
} from '../../src/shared/shortcuts'

describe('Separate Selection Boxes, Rotating Box, and Keyboard Shortcuts', () => {
  it('A & D: separate boxes for ungrouped objects, 1 box for group, rotating box preserves angle & avoids skew on resize, resetBoxAngle & .rgm round-trip', () => {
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
        payload: { actionId: idA, celId, shape: 'rectangle', x: 100, y: 100, width: 100, height: 60, stroke, fill: null }
      }).ok
    ).toBe(true)
    expect(
      processor.execute({
        type: 'shape.add',
        payload: { actionId: idB, celId, shape: 'rectangle', x: 300, y: 100, width: 80, height: 60, stroke, fill: null }
      }).ok
    ).toBe(true)

    // Ungrouped: 2 separate selection boxes
    expect(getSelectionBoxGroups(processor.getProject().paths, [idA, idB])).toHaveLength(2)

    // Group: 1 combined selection box
    expect(processor.execute({ type: 'path.group', payload: { actionIds: [idA, idB] } }).ok).toBe(true)
    expect(getSelectionBoxGroups(processor.getProject().paths, [idA, idB])).toHaveLength(1)

    // Rotate group 45 deg
    expect(
      processor.execute({
        type: 'path.rotateAroundCenter',
        payload: { actionIds: [idA, idB], rotationDeg: 45 }
      }).ok
    ).toBe(true)
    expect(processor.getProject().paths[idA]!.boxAngleDeg).toBeCloseTo(45, 1)
    expect(processor.getProject().paths[idB]!.boxAngleDeg).toBeCloseTo(45, 1)

    // Ungroup: 2 separate boxes again, each keeping its 45-deg angle
    expect(processor.execute({ type: 'path.ungroup', payload: { actionIds: [idA, idB] } }).ok).toBe(true)
    expect(getSelectionBoxGroups(processor.getProject().paths, [idA, idB])).toHaveLength(2)
    expect(processor.getProject().paths[idA]!.boxAngleDeg).toBeCloseTo(45, 1)

    // Scale rotated rect along its own box X-axis without skewing 90-degree corners
    const rect = createRectPath(100, 100, 100, 60, stroke, null, () => globalThis.crypto.randomUUID())
    const rotated = transformPathData(rect, { rotationDeg: 45 })
    expect(rotated.boxAngleDeg).toBeCloseTo(45, 1)
    const scaled = transformPathData(rotated, { scaleX: 2, scaleY: 1 })
    const n = scaled.subpaths[0]!.nodes
    const v1x = n[1]!.x - n[0]!.x
    const v1y = n[1]!.y - n[0]!.y
    const v2x = n[3]!.x - n[0]!.x
    const v2y = n[3]!.y - n[0]!.y
    expect(Math.abs(v1x * v2x + v1y * v2y)).toBeLessThan(1e-2)

    const ob = getOrientedPathsBounds([scaled])
    expect(ob.angleDeg).toBeCloseTo(45, 1)
    expect(ob.width).toBeCloseTo(204, 0)

    // Reset box angle straightens box without moving nodes, supports undo/redo
    const beforeX = processor.getProject().paths[idA]!.subpaths[0]!.nodes[0]!.x
    expect(processor.execute({ type: 'path.resetBoxAngle', payload: { actionIds: [idA] } }).ok).toBe(true)
    expect(processor.getProject().paths[idA]!.boxAngleDeg).toBe(0)
    expect(processor.getProject().paths[idA]!.subpaths[0]!.nodes[0]!.x).toBe(beforeX)
    expect(processor.undo().ok).toBe(true)
    expect(processor.getProject().paths[idA]!.boxAngleDeg).toBeCloseTo(45, 1)
    expect(processor.redo().ok).toBe(true)
    expect(processor.getProject().paths[idA]!.boxAngleDeg).toBe(0)

    // .rgm save & reopen preserves boxAngleDeg
    const saved = serializeRgmArchive(processor.getProject())
    const reopened = parseRgmArchive(saved)
    expect(reopened.ok).toBe(true)
    if (reopened.ok) {
      expect(reopened.project.paths[idB]!.boxAngleDeg).toBeCloseTo(45, 1)
    }
  })

  it('C: keyboard shortcut matching, Mac Cmd formatting, and duplicate detection', () => {
    expect(matchesShortcutEvent({ key: 'r', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false }, DEFAULT_SHORTCUT_MAP['tool.rect']!)).toBe(true)
    expect(matchesShortcutEvent({ key: 'z', ctrlKey: true, metaKey: false, shiftKey: true, altKey: false }, DEFAULT_SHORTCUT_MAP['edit.redo']!)).toBe(true)
    expect(matchesShortcutEvent({ key: ']', ctrlKey: true, metaKey: false, shiftKey: true, altKey: false }, DEFAULT_SHORTCUT_MAP['object.front']!)).toBe(true)
    expect(formatShortcutForPlatform('Ctrl+Shift+G', true)).toBe('Cmd+Shift+G')

    const dups = findDuplicateShortcuts({ ...DEFAULT_SHORTCUT_MAP, 'tool.rect': 'V' })
    expect(dups['V']).toContain('tool.arrow')
    expect(dups['V']).toContain('tool.rect')
  })
})
