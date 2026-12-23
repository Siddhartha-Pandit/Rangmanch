import { describe, expect, it } from 'vitest'
import { createEmptyProject } from '../../src/shared/commands'
import { SIZE_PRESETS } from '../../src/shared/presets'

describe('Project presets and defaults', () => {
  it('defaults empty name to Untitled', () => {
    const p = createEmptyProject({ name: '   ' })
    expect(p.name).toBe('Untitled')
  })

  it('creates a valid project with exact dimensions for every preset', () => {
    for (const preset of SIZE_PRESETS) {
      const p = createEmptyProject({
        name: `Test ${preset.label}`,
        width: preset.width,
        height: preset.height,
        fps: 24,
        background: '#FFFFFF'
      })
      expect(p.width).toBe(preset.width)
      expect(p.height).toBe(preset.height)
      expect(p.layerOrder).toHaveLength(1)
      expect(Object.keys(p.cels)).toHaveLength(1)
    }
  })
})
