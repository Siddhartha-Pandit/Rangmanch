import { describe, expect, it } from 'vitest'
import {
  BUILTIN_BRUSHES,
  loadBrushesFromModules,
  sampleBrushStamps
} from '../../src/shared/brushes'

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
})
