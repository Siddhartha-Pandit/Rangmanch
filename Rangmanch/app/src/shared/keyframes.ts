import type { Easing, Keyframe, Project } from './schema'

export function applyEasing(t: number, easing: Easing): number {
  const clamped = Math.max(0, Math.min(1, t))
  switch (easing) {
    case 'hold':
      return 0
    case 'easeIn':
      return clamped * clamped
    case 'easeOut':
      return 1 - (1 - clamped) * (1 - clamped)
    case 'easeInOut':
      return clamped < 0.5
        ? 2 * clamped * clamped
        : 1 - Math.pow(-2 * clamped + 2, 2) / 2
    case 'linear':
    default:
      return clamped
  }
}

export function evaluateKeyframeProperty(
  keyframes: Keyframe[],
  targetType: Keyframe['targetType'],
  targetId: string,
  property: Keyframe['property'],
  frame: number,
  fallback: number | [number, number]
): number | [number, number] {
  const matching = keyframes
    .filter(
      (k) => k.targetType === targetType && k.targetId === targetId && k.property === property
    )
    .sort((a, b) => a.frame - b.frame)

  if (matching.length === 0) return fallback
  if (matching.length === 1 || frame <= matching[0]!.frame) {
    return matching[0]!.value
  }
  const last = matching[matching.length - 1]!
  if (frame >= last.frame) {
    return last.value
  }

  for (let i = 0; i < matching.length - 1; i++) {
    const k0 = matching[i]!
    const k1 = matching[i + 1]!
    if (frame >= k0.frame && frame <= k1.frame) {
      const span = Math.max(1, k1.frame - k0.frame)
      const u = applyEasing((frame - k0.frame) / span, k0.easing)
      if (Array.isArray(k0.value) && Array.isArray(k1.value)) {
        return [
          k0.value[0] + (k1.value[0] - k0.value[0]) * u,
          k0.value[1] + (k1.value[1] - k0.value[1]) * u
        ]
      }
      if (typeof k0.value === 'number' && typeof k1.value === 'number') {
        return k0.value + (k1.value - k0.value) * u
      }
      return k0.value
    }
  }
  return fallback
}

export interface EvaluatedCamera {
  x: number
  y: number
  zoom: number
  rotation: number
}

export function evaluateCameraAtFrame(project: Project, frame: number): EvaluatedCamera {
  const pos = evaluateKeyframeProperty(
    project.keyframes,
    'camera',
    project.camera.id,
    'position',
    frame,
    [project.camera.x, project.camera.y]
  )
  const scale = evaluateKeyframeProperty(
    project.keyframes,
    'camera',
    project.camera.id,
    'scale',
    frame,
    project.camera.zoom
  )
  const rotation = evaluateKeyframeProperty(
    project.keyframes,
    'camera',
    project.camera.id,
    'rotation',
    frame,
    project.camera.rotation
  )

  return {
    x: Array.isArray(pos) ? pos[0] : project.camera.x,
    y: Array.isArray(pos) ? pos[1] : project.camera.y,
    zoom: typeof scale === 'number' ? scale : Array.isArray(scale) ? scale[0] : project.camera.zoom,
    rotation: typeof rotation === 'number' ? rotation : project.camera.rotation
  }
}

export interface EvaluatedLayerTransform {
  x: number
  y: number
  scaleX: number
  scaleY: number
  rotation: number
  opacity: number
}

export function evaluateLayerAtFrame(
  project: Project,
  layerId: string,
  frame: number
): EvaluatedLayerTransform | null {
  const layer = project.layers[layerId]
  if (!layer) return null

  const pos = evaluateKeyframeProperty(
    project.keyframes,
    'layer',
    layerId,
    'position',
    frame,
    [layer.transform.x, layer.transform.y]
  )
  const scale = evaluateKeyframeProperty(
    project.keyframes,
    'layer',
    layerId,
    'scale',
    frame,
    [layer.transform.scaleX, layer.transform.scaleY]
  )
  const rotation = evaluateKeyframeProperty(
    project.keyframes,
    'layer',
    layerId,
    'rotation',
    frame,
    layer.transform.rotation
  )
  const opacity = evaluateKeyframeProperty(
    project.keyframes,
    'layer',
    layerId,
    'opacity',
    frame,
    layer.opacity
  )

  return {
    x: Array.isArray(pos) ? pos[0] : layer.transform.x,
    y: Array.isArray(pos) ? pos[1] : layer.transform.y,
    scaleX: Array.isArray(scale) ? scale[0] : typeof scale === 'number' ? scale : layer.transform.scaleX,
    scaleY: Array.isArray(scale) ? scale[1] : typeof scale === 'number' ? scale : layer.transform.scaleY,
    rotation: typeof rotation === 'number' ? rotation : layer.transform.rotation,
    opacity: typeof opacity === 'number' ? opacity : layer.opacity
  }
}
