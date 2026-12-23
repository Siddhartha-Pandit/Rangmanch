import type { Brush, StrokePoint } from '../schema'

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function evaluatePressureCurve(curve: number[], pressure: number): number {
  if (curve.length === 0) return pressure
  if (curve.length === 1) return curve[0]!
  const p = Math.max(0, Math.min(1, pressure))
  const scaled = p * (curve.length - 1)
  const idx = Math.min(curve.length - 2, Math.floor(scaled))
  const frac = scaled - idx
  return curve[idx]! * (1 - frac) + curve[idx + 1]! * frac
}

export interface BrushStamp {
  x: number
  y: number
  radius: number
  opacity: number
  angle: number
  tip: string
  grain: number
}

/**
 * Deterministically samples a vector stroke into positioned brush stamps
 * using the brush's spacing, scatter, jitter, and pressureCurve.
 */
export function sampleBrushStamps(
  points: StrokePoint[],
  brush: Brush,
  baseSize: number,
  baseOpacity: number,
  seed: number
): BrushStamp[] {
  if (points.length === 0) return []
  const rng = mulberry32(seed)
  const stamps: BrushStamp[] = []

  const stepDist = Math.max(1, brush.spacing * baseSize)
  const pushStamp = (pt: StrokePoint, angle: number): void => {
    const pFactor = evaluatePressureCurve(brush.pressureCurve, pt.pressure || 0.65)
    const sizeJitter = 1 - brush.jitter * 0.5 * rng()
    const opacityJitter = 1 - brush.jitter * 0.35 * rng()
    const scatterRadius = brush.scatter * baseSize * rng()
    const scatterAngle = rng() * Math.PI * 2

    stamps.push({
      x: pt.x + Math.cos(scatterAngle) * scatterRadius,
      y: pt.y + Math.sin(scatterAngle) * scatterRadius,
      radius: Math.max(0.5, (baseSize * pFactor * sizeJitter) / 2),
      opacity: Math.max(0.01, Math.min(1, baseOpacity * (0.4 + 0.6 * pFactor) * opacityJitter)),
      angle: angle + (brush.jitter > 0 ? (rng() - 0.5) * brush.jitter * 0.8 : 0),
      tip: brush.tip,
      grain: brush.grain
    })
  }

  pushStamp(points[0]!, 0)
  let accum = 0

  for (let i = 1; i < points.length; i++) {
    const p0 = points[i - 1]!
    const p1 = points[i]!
    const dx = p1.x - p0.x
    const dy = p1.y - p0.y
    const segLen = Math.hypot(dx, dy)
    if (segLen < 0.001) continue
    const angle = Math.atan2(dy, dx)

    let d = stepDist - accum
    while (d <= segLen) {
      const t = d / segLen
      pushStamp(
        {
          x: p0.x + dx * t,
          y: p0.y + dy * t,
          pressure: p0.pressure + (p1.pressure - p0.pressure) * t,
          tiltX: p0.tiltX + (p1.tiltX - p0.tiltX) * t,
          tiltY: p0.tiltY + (p1.tiltY - p0.tiltY) * t,
          time: p0.time + (p1.time - p0.time) * t
        },
        angle
      )
      d += stepDist
    }
    accum = segLen - (d - stepDist)
  }

  return stamps
}
