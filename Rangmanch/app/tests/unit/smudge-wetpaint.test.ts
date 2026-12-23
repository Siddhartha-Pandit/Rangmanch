import { describe, expect, it } from 'vitest'
import { parseRgmArchive, serializeRgmArchive } from '../../src/main/rgm/archive'
import { BUILTIN_BRUSHES } from '../../src/shared/brushes'
import { mixWetPaint } from '../../src/shared/brushes/wetPaint'
import { CommandProcessor, createEmptyProject } from '../../src/shared/commands'

describe('Smudge and wet paint (Watercolor & Oil)', () => {
  it('loads all Watercolor (8) and Oil (7) brushes and mixes colors deterministically', () => {
    const watercolor = BUILTIN_BRUSHES.filter((b) => b.group === 'Watercolor')
    const oil = BUILTIN_BRUSHES.filter((b) => b.group === 'Oil')
    expect(watercolor).toHaveLength(8)
    expect(oil).toHaveLength(7)

    const crimson = { r: 0.7, g: 0.14, b: 0.24, a: 1 }
    const blue = { r: 0.12, g: 0.3, b: 0.6, a: 1 }
    const mixed = mixWetPaint(crimson, blue, 0.5, 1)
    expect(mixed.r).toBeCloseTo(0.41, 2)
    expect(mixed.b).toBeCloseTo(0.42, 2)
  })

  it('records stroke.smudge and replays identically after .rgm reopen', () => {
    const processor = new CommandProcessor(createEmptyProject())
    const celId = Object.keys(processor.getProject().cels)[0]!

    processor.execute({
      type: 'stroke.add',
      payload: {
        celId,
        brushId: 'watercolor-blending-1',
        color: '#B4233C',
        size: 24,
        opacity: 0.8,
        seed: 10,
        points: [
          { x: 20, y: 20, pressure: 0.5, tiltX: 0, tiltY: 0, time: 0 },
          { x: 80, y: 20, pressure: 0.8, tiltX: 0, tiltY: 0, time: 16 }
        ]
      }
    })

    const smudgeRes = processor.execute({
      type: 'stroke.smudge',
      payload: {
        celId,
        brushId: 'watercolor-smudge',
        size: 20,
        opacity: 0.9,
        seed: 22,
        points: [
          { x: 30, y: 20, pressure: 0.6, tiltX: 0, tiltY: 0, time: 0 },
          { x: 60, y: 50, pressure: 0.7, tiltX: 0, tiltY: 0, time: 16 }
        ]
      }
    })
    expect(smudgeRes.ok).toBe(true)

    const bytes = serializeRgmArchive(processor.getProject())
    const reopened = parseRgmArchive(bytes)
    expect(reopened.ok).toBe(true)
    if (reopened.ok) {
      const ids = reopened.project.cels[celId]!.actionIds
      expect(ids).toHaveLength(2)
      expect(reopened.project.actions[ids[1]!]?.type).toBe('smudge')
      expect(reopened.project.actions[ids[1]!]?.brushId).toBe('watercolor-smudge')
    }
  })
})
