import { describe, expect, it } from 'vitest'
import { CommandProcessor, createEmptyProject } from '../../src/shared/commands'
import { computeFloodFill } from '../../src/shared/fill'

describe('Selection and vector transform', () => {
  it('splits a partly selected stroke at the selection edge and moves only the selected part', () => {
    const processor = new CommandProcessor(createEmptyProject())
    const celId = Object.keys(processor.getProject().cels)[0]!

    // Stroke from x=0 to x=100
    processor.execute({
      type: 'stroke.add',
      payload: {
        celId,
        brushId: 'pen-gel',
        color: '#B4233C',
        size: 10,
        opacity: 1,
        points: [
          { x: 0, y: 50, pressure: 0.5, tiltX: 0, tiltY: 0, time: 0 },
          { x: 100, y: 50, pressure: 0.5, tiltX: 0, tiltY: 0, time: 20 }
        ]
      }
    })

    // Select right half (x >= 50) and move it by dy = +40
    const res = processor.execute({
      type: 'selection.transform',
      payload: {
        celId,
        shape: { kind: 'rectangle', x: 50, y: 0, width: 60, height: 100 },
        dx: 0,
        dy: 40
      }
    })

    expect(res.ok).toBe(true)
    const after = processor.getProject()
    const actionIds = after.cels[celId]!.actionIds
    // Split into 2 vector stroke actions: outside [0..50] and moved inside [50..100]
    expect(actionIds).toHaveLength(2)

    const seg0 = after.strokePoints[actionIds[0]!]!
    const seg1 = after.strokePoints[actionIds[1]!]!
    expect(seg0[0]!.y).toBe(50)
    expect(seg1[0]!.y).toBe(90)

    // Undo restores the single original stroke
    expect(processor.undo().ok).toBe(true)
    expect(processor.getProject().cels[celId]!.actionIds).toHaveLength(1)
  })

  it('does nothing on an empty selection', () => {
    const processor = new CommandProcessor(createEmptyProject())
    const celId = Object.keys(processor.getProject().cels)[0]!
    const before = processor.getProject()

    const res = processor.execute({
      type: 'selection.delete',
      payload: {
        celId,
        shape: { kind: 'rectangle', x: 10, y: 10, width: 50, height: 50 }
      }
    })

    expect(res.ok).toBe(false)
    expect(processor.getProject()).toBe(before)
  })
})

describe('Gap-closing flood fill', () => {
  it('closes small gaps and detects open areas', () => {
    const width = 40
    const height = 40
    const rgba = new Uint8ClampedArray(width * height * 4)

    // Draw a 20x20 box from (10,10) to (29,29) with a 2px gap at top edge (x=19,20, y=10)
    const setPixel = (x: number, y: number): void => {
      const idx = (y * width + x) * 4
      rgba[idx] = 30
      rgba[idx + 1] = 30
      rgba[idx + 2] = 34
      rgba[idx + 3] = 255
    }

    for (let x = 10; x <= 29; x++) {
      if (x !== 19 && x !== 20) setPixel(x, 10)
      setPixel(x, 29)
    }
    for (let y = 10; y <= 29; y++) {
      setPixel(10, y)
      setPixel(29, y)
    }

    // With gapSize = 0, fill leaks out to boundary
    const leaked = computeFloodFill({
      width,
      height,
      rgba,
      startX: 20,
      startY: 20,
      tolerance: 32,
      gapSize: 0
    })
    expect(leaked.hitBoundary).toBe(true)

    // With gapSize = 4, fill stays inside the box
    const closed = computeFloodFill({
      width,
      height,
      rgba,
      startX: 20,
      startY: 20,
      tolerance: 32,
      gapSize: 4
    })
    expect(closed.hitBoundary).toBe(false)
    expect(closed.pixelCount).toBeGreaterThan(150)
    expect(closed.pixelCount).toBeLessThan(400)
  })
})
