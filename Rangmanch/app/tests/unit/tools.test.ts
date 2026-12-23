import { describe, expect, it } from 'vitest'
import {
  hexToRgb,
  hsbToRgb,
  hslToRgb,
  normalizeHex,
  rgbToHex,
  rgbToHsb,
  rgbToHsl
} from '../../src/shared/color'
import { CommandProcessor, createEmptyProject } from '../../src/shared/commands'

describe('Color format conversions', () => {
  it('agrees across HEX, RGB, HSB, and HSL round-trips', () => {
    const samples = ['#B4233C', '#1F4E9A', '#1E7A46', '#FFFFFF', '#000000', '#F0647A']
    for (const hex of samples) {
      const rgb = hexToRgb(hex)
      expect(rgb).not.toBeNull()
      if (!rgb) continue

      expect(rgbToHex(rgb)).toBe(hex)

      const hsb = rgbToHsb(rgb)
      const fromHsb = rgbToHex(hsbToRgb(hsb))
      const rgbFromHsb = hexToRgb(fromHsb)!
      expect(Math.abs(rgbFromHsb.r - rgb.r)).toBeLessThanOrEqual(3)
      expect(Math.abs(rgbFromHsb.g - rgb.g)).toBeLessThanOrEqual(3)
      expect(Math.abs(rgbFromHsb.b - rgb.b)).toBeLessThanOrEqual(3)

      const hsl = rgbToHsl(rgb)
      const fromHsl = rgbToHex(hslToRgb(hsl))
      const rgbFromHsl = hexToRgb(fromHsl)!
      expect(Math.abs(rgbFromHsl.r - rgb.r)).toBeLessThanOrEqual(3)
      expect(Math.abs(rgbFromHsl.g - rgb.g)).toBeLessThanOrEqual(3)
      expect(Math.abs(rgbFromHsl.b - rgb.b)).toBeLessThanOrEqual(3)
    }
  })

  it('rejects invalid hex values', () => {
    expect(normalizeHex('not-hex')).toBeNull()
    expect(normalizeHex('#12345')).toBeNull()
    expect(normalizeHex('#GGGGGG')).toBeNull()
    expect(normalizeHex('b4233c')).toBe('#B4233C')
  })
})

describe('Eraser commands', () => {
  it('supports partial erase (stroke.erase) and whole-stroke remove (stroke.remove) with undo', () => {
    const processor = new CommandProcessor(createEmptyProject())
    const celId = Object.keys(processor.getProject().cels)[0]!

    processor.execute({
      type: 'stroke.add',
      payload: {
        celId,
        brushId: 'pen-gel',
        color: '#B4233C',
        size: 16,
        opacity: 1,
        points: [
          { x: 10, y: 10, pressure: 0.5, tiltX: 0, tiltY: 0, time: 0 },
          { x: 100, y: 100, pressure: 0.5, tiltX: 0, tiltY: 0, time: 10 }
        ]
      }
    })

    const strokeId = processor.getProject().cels[celId]!.actionIds[0]!

    const eraseRes = processor.execute({
      type: 'stroke.erase',
      payload: {
        celId,
        size: 20,
        opacity: 0.5,
        points: [{ x: 50, y: 50, pressure: 0.5, tiltX: 0, tiltY: 0, time: 0 }]
      }
    })
    expect(eraseRes.ok).toBe(true)
    expect(processor.getProject().cels[celId]!.actionIds).toHaveLength(2)
    const eraseId = processor.getProject().cels[celId]!.actionIds[1]!
    expect(processor.getProject().actions[eraseId]?.type).toBe('erase')

    const removeRes = processor.execute({
      type: 'stroke.remove',
      payload: { celId, actionId: strokeId }
    })
    expect(removeRes.ok).toBe(true)
    expect(processor.getProject().cels[celId]!.actionIds).toEqual([eraseId])

    expect(processor.undo().ok).toBe(true)
    expect(processor.getProject().cels[celId]!.actionIds).toEqual([strokeId, eraseId])
  })
})
