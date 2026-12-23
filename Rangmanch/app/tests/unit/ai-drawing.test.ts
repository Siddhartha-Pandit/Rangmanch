import { describe, expect, it } from 'vitest'
import { ensureAiLayer, runProgressiveAiStroke } from '../../src/shared/aiDrawing'
import { CommandProcessor, createEmptyProject } from '../../src/shared/commands'

describe('AI progressive drawing', () => {
  it('draws on a dedicated AI Layer by default and supports undo', async () => {
    const processor = new CommandProcessor(createEmptyProject())
    const { layerId, celId } = ensureAiLayer(processor)
    expect(processor.getProject().layers[layerId]?.name).toBe('AI Layer')

    const progressCounts: number[] = []
    const res = await runProgressiveAiStroke(
      processor,
      {
        color: '#B4233C',
        size: 14,
        opacity: 1,
        points: [
          { x: 10, y: 10, pressure: 0.5, tiltX: 0, tiltY: 0, time: 0 },
          { x: 40, y: 40, pressure: 0.7, tiltX: 0, tiltY: 0, time: 16 },
          { x: 80, y: 20, pressure: 0.9, tiltX: 0, tiltY: 0, time: 32 }
        ]
      },
      {
        isPaused: () => false,
        isStopped: () => false,
        stepDelayMs: 0,
        onProgressPoints: (pts) => progressCounts.push(pts.length)
      }
    )

    expect(res.ok).toBe(true)
    expect(progressCounts).toEqual([1, 2, 3, 0])
    expect(processor.getProject().cels[celId]?.actionIds).toHaveLength(1)

    // Undo reverts the AI stroke
    expect(processor.undo().ok).toBe(true)
    expect(processor.getProject().cels[celId]?.actionIds).toHaveLength(0)
  })

  it('stops immediately without committing when stopped mid-stroke', async () => {
    const processor = new CommandProcessor(createEmptyProject())
    const { celId } = ensureAiLayer(processor)
    let stopped = false

    const res = await runProgressiveAiStroke(
      processor,
      {
        points: [
          { x: 10, y: 10, pressure: 0.5, tiltX: 0, tiltY: 0, time: 0 },
          { x: 40, y: 40, pressure: 0.7, tiltX: 0, tiltY: 0, time: 16 },
          { x: 80, y: 20, pressure: 0.9, tiltX: 0, tiltY: 0, time: 32 }
        ]
      },
      {
        isPaused: () => false,
        isStopped: () => stopped,
        stepDelayMs: 1,
        onProgressPoints: (pts) => {
          if (pts.length === 2) stopped = true
        }
      }
    )

    expect(res.ok).toBe(false)
    if (!res.ok) {
      expect(res.stopped).toBe(true)
    }
    expect(processor.getProject().cels[celId]?.actionIds).toHaveLength(0)
  })
})
