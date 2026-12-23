import type { CommandProcessor } from './commands'
import type { StrokePoint } from './schema'

export interface AiStrokeRequest {
  brushId?: string
  color?: string
  size?: number
  opacity?: number
  points: StrokePoint[]
}

export interface ProgressiveDrawController {
  isPaused: () => boolean
  isStopped: () => boolean
  onProgressPoints?: (partialPoints: StrokePoint[], color: string, size: number, opacity: number) => void
  stepDelayMs?: number
}

/**
 * Ensures a dedicated "AI Layer" exists on the project and returns its layerId and celId.
 */
export function ensureAiLayer(processor: CommandProcessor): { layerId: string; celId: string } {
  const project = processor.getProject()
  const existing = Object.values(project.layers).find(
    (l) => l.type === 'drawing' && l.name === 'AI Layer'
  )
  if (existing) {
    const cel = Object.values(project.cels).find((c) => c.layerId === existing.id)
    if (cel) {
      return { layerId: existing.id, celId: cel.id }
    }
  }

  const layerId = globalThis.crypto.randomUUID()
  const addRes = processor.execute({
    type: 'layer.add',
    source: 'ai',
    payload: { id: layerId, name: 'AI Layer', layerType: 'drawing', parentId: null }
  })
  if (!addRes.ok) {
    throw new Error(addRes.error)
  }
  const nextProject = processor.getProject()
  const cel = Object.values(nextProject.cels).find((c) => c.layerId === layerId)
  if (!cel) {
    throw new Error('Failed to create cel for AI Layer')
  }
  return { layerId, celId: cel.id }
}

/**
 * Streams points progressively so the user sees human-like drawing and can
 * pause or stop at any time. Commits the final vector stroke through CommandProcessor
 * only if not stopped.
 */
export async function runProgressiveAiStroke(
  processor: CommandProcessor,
  req: AiStrokeRequest,
  controller: ProgressiveDrawController
): Promise<{ ok: true; actionId: string } | { ok: false; stopped?: boolean; error: string }> {
  if (req.points.length === 0) {
    return { ok: false, error: 'AI stroke requires at least 1 point' }
  }

  const { celId } = ensureAiLayer(processor)
  const color = req.color ?? '#1E1E22'
  const size = req.size ?? 12
  const opacity = req.opacity ?? 1
  const brushId = req.brushId ?? 'pen-gel'
  const delayMs = controller.stepDelayMs ?? 12

  const streamed: StrokePoint[] = []
  for (const pt of req.points) {
    while (controller.isPaused() && !controller.isStopped()) {
      await new Promise((r) => setTimeout(r, 25))
    }
    if (controller.isStopped()) {
      controller.onProgressPoints?.([], color, size, opacity)
      return { ok: false, stopped: true, error: 'AI drawing stopped by user' }
    }
    streamed.push(pt)
    controller.onProgressPoints?.([...streamed], color, size, opacity)
    if (delayMs > 0) {
      await new Promise((r) => setTimeout(r, delayMs))
    }
  }

  controller.onProgressPoints?.([], color, size, opacity)
  const actionId = globalThis.crypto.randomUUID()
  const res = processor.execute({
    type: 'stroke.add',
    source: 'ai',
    payload: {
      actionId,
      celId,
      brushId,
      color,
      size,
      opacity,
      points: streamed
    }
  })

  if (!res.ok) {
    return { ok: false, error: res.error }
  }
  return { ok: true, actionId }
}
