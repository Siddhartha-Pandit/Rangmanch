import { describe, expect, it } from 'vitest'
import { parseRgmArchive, serializeRgmArchive } from '../../src/main/rgm/archive'
import {
  BUILTIN_BRUSHES,
  getBrushGroups,
  loadBrushesFromModules,
  sampleBrushStamps
} from '../../src/shared/brushes'
import { CommandProcessor, createEmptyProject } from '../../src/shared/commands'

describe('Brush engine and data-driven registry', () => {
  it('loads a new brush solely from a settings JSON module', () => {
    const customModules = {
      './presets/custom-splatter.json': {
        default: {
          id: 'custom-splatter',
          name: 'Custom Splatter',
          group: 'Patterns',
          tip: 'splatter',
          spacing: 0.4,
          jitter: 0.6,
          scatter: 0.8,
          grain: 0.3,
          wetness: 0.1,
          mixing: 0,
          pressureCurve: [0.2, 0.8, 1.0]
        }
      }
    }
    const loaded = loadBrushesFromModules(customModules)
    expect(loaded).toHaveLength(1)
    expect(loaded[0]?.id).toBe('custom-splatter')
    expect(BUILTIN_BRUSHES.length).toBeGreaterThanOrEqual(1)
  })

  it('samples deterministic stamps with the same seed', () => {
    const brush = {
      id: 'test-spray',
      name: 'Test Spray',
      group: 'Airbrushes',
      tip: 'soft',
      spacing: 0.25,
      jitter: 0.5,
      scatter: 0.7,
      grain: 0.4,
      wetness: 0,
      mixing: 0,
      pressureCurve: [0.2, 1.0]
    }
    const points = [
      { x: 0, y: 0, pressure: 0.5, tiltX: 0, tiltY: 0, time: 0 },
      { x: 100, y: 0, pressure: 0.9, tiltX: 0, tiltY: 0, time: 20 }
    ]

    const runA = sampleBrushStamps(points, brush, 20, 0.8, 42)
    const runB = sampleBrushStamps(points, brush, 20, 0.8, 42)
    const runC = sampleBrushStamps(points, brush, 20, 0.8, 99)

    expect(runA.length).toBeGreaterThan(5)
    expect(runA).toEqual(runB)
    expect(runA).not.toEqual(runC)
  })

  it('loads all 58 brushes across the 7 Step 11 groups and replays each identically', () => {
    const groups = getBrushGroups(BUILTIN_BRUSHES)
    expect(groups).toEqual(
      expect.arrayContaining([
        'Pens',
        'Pencils',
        'Markers',
        'Calligraphy',
        'Crayons and pastels',
        'Airbrushes',
        'Patterns'
      ])
    )
    expect(BUILTIN_BRUSHES.length).toBeGreaterThanOrEqual(58)

    const points = [
      { x: 10, y: 10, pressure: 0.3, tiltX: 0, tiltY: 0, time: 0 },
      { x: 120, y: 80, pressure: 0.9, tiltX: 5, tiltY: -3, time: 25 }
    ]

    for (const brush of BUILTIN_BRUSHES) {
      const s1 = sampleBrushStamps(points, brush, 24, 0.85, 12345)
      const s2 = sampleBrushStamps(points, brush, 24, 0.85, 12345)
      expect(s1.length).toBeGreaterThan(0)
      expect(s1).toEqual(s2)
    }

    // Verify a brush stroke survives .rgm save/open and replays identically
    const processor = new CommandProcessor(createEmptyProject())
    const celId = Object.keys(processor.getProject().cels)[0]!
    processor.execute({
      type: 'stroke.add',
      payload: {
        celId,
        brushId: 'pattern-maple-1',
        color: '#B4233C',
        size: 28,
        opacity: 0.9,
        seed: 777,
        points
      }
    })

    const saved = serializeRgmArchive(processor.getProject())
    const reopened = parseRgmArchive(saved)
    expect(reopened.ok).toBe(true)
    if (reopened.ok) {
      const aid = reopened.project.cels[celId]!.actionIds[0]!
      const act = reopened.project.actions[aid]!
      const pts = reopened.project.strokePoints[aid]!
      const maple = BUILTIN_BRUSHES.find((b) => b.id === act.brushId)!
      const replayed = sampleBrushStamps(pts, maple, act.size, act.opacity, act.seed)
      const original = sampleBrushStamps(points, maple, 28, 0.9, 777)
      expect(replayed).toHaveLength(original.length)
      for (let i = 0; i < original.length; i++) {
        expect(replayed[i]!.x).toBeCloseTo(original[i]!.x, 5)
        expect(replayed[i]!.y).toBeCloseTo(original[i]!.y, 5)
        expect(replayed[i]!.radius).toBeCloseTo(original[i]!.radius, 5)
        expect(replayed[i]!.opacity).toBeCloseTo(original[i]!.opacity, 5)
      }
    }
  })
})
