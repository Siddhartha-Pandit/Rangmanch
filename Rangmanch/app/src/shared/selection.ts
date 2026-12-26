import { z } from 'zod'
import type { StrokePoint } from './schema'

export const selectionShapeSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('rectangle'),
    x: z.number().finite(),
    y: z.number().finite(),
    width: z.number().finite(),
    height: z.number().finite()
  }),
  z.object({
    kind: z.literal('ellipse'),
    cx: z.number().finite(),
    cy: z.number().finite(),
    rx: z.number().positive().finite(),
    ry: z.number().positive().finite()
  }),
  z.object({
    kind: z.literal('lasso'),
    points: z.array(z.object({ x: z.number().finite(), y: z.number().finite() })).min(3)
  })
])

export type SelectionShape = z.infer<typeof selectionShapeSchema>

export function isPointInSelection(x: number, y: number, shape: SelectionShape): boolean {
  switch (shape.kind) {
    case 'rectangle': {
      const minX = Math.min(shape.x, shape.x + shape.width)
      const maxX = Math.max(shape.x, shape.x + shape.width)
      const minY = Math.min(shape.y, shape.y + shape.height)
      const maxY = Math.max(shape.y, shape.y + shape.height)
      return x >= minX && x <= maxX && y >= minY && y <= maxY
    }
    case 'ellipse': {
      const dx = (x - shape.cx) / shape.rx
      const dy = (y - shape.cy) / shape.ry
      return dx * dx + dy * dy <= 1
    }
    case 'lasso': {
      let inside = false
      const pts = shape.points
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const xi = pts[i]!.x
        const yi = pts[i]!.y
        const xj = pts[j]!.x
        const yj = pts[j]!.y
        const intersect =
          yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-9) + xi
        if (intersect) inside = !inside
      }
      return inside
    }
  }
}

function findBoundaryT(p0: StrokePoint, p1: StrokePoint, shape: SelectionShape): number {
  const inside0 = isPointInSelection(p0.x, p0.y, shape)
  let lo = 0
  let hi = 1
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2
    const mx = p0.x + (p1.x - p0.x) * mid
    const my = p0.y + (p1.y - p0.y) * mid
    if (isPointInSelection(mx, my, shape) === inside0) {
      lo = mid
    } else {
      hi = mid
    }
  }
  return (lo + hi) / 2
}

function interpolatePoint(p0: StrokePoint, p1: StrokePoint, t: number): StrokePoint {
  return {
    x: p0.x + (p1.x - p0.x) * t,
    y: p0.y + (p1.y - p0.y) * t,
    pressure: p0.pressure + (p1.pressure - p0.pressure) * t,
    tiltX: p0.tiltX + (p1.tiltX - p0.tiltX) * t,
    tiltY: p0.tiltY + (p1.tiltY - p0.tiltY) * t,
    time: p0.time + (p1.time - p0.time) * t
  }
}

export interface SplitStrokeResult {
  insideSegments: StrokePoint[][]
  outsideSegments: StrokePoint[][]
}

/**
 * Splits a vector stroke at the selection boundary into inside and outside segments.
 */
export function splitStrokeBySelection(
  points: StrokePoint[],
  shape: SelectionShape
): SplitStrokeResult {
  if (points.length === 0) {
    return { insideSegments: [], outsideSegments: [] }
  }

  const insideSegments: StrokePoint[][] = []
  const outsideSegments: StrokePoint[][] = []

  let currentInside = isPointInSelection(points[0]!.x, points[0]!.y, shape)
  let currentSegment: StrokePoint[] = [{ ...points[0]! }]

  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1]!
    const curr = points[i]!
    const nextInside = isPointInSelection(curr.x, curr.y, shape)

    if (nextInside === currentInside) {
      currentSegment.push({ ...curr })
    } else {
      const t = findBoundaryT(prev, curr, shape)
      const edgePt = interpolatePoint(prev, curr, t)
      currentSegment.push(edgePt)

      if (currentInside) {
        insideSegments.push(currentSegment)
      } else {
        outsideSegments.push(currentSegment)
      }

      currentInside = nextInside
      currentSegment = [{ ...edgePt }, { ...curr }]
    }
  }

  if (currentSegment.length > 0) {
    if (currentInside) {
      insideSegments.push(currentSegment)
    } else {
      outsideSegments.push(currentSegment)
    }
  }

  return { insideSegments, outsideSegments }
}

export interface VectorTransformParams {
  dx?: number
  dy?: number
  scaleX?: number
  scaleY?: number
  rotationDeg?: number
  flipX?: boolean
  flipY?: boolean
  pivotX?: number
  pivotY?: number
  scaleStrokeWidth?: boolean
}

export function transformStrokePoints(
  points: StrokePoint[],
  params: VectorTransformParams
): StrokePoint[] {
  const dx = params.dx ?? 0
  const dy = params.dy ?? 0
  const sx = (params.scaleX ?? 1) * (params.flipX ? -1 : 1)
  const sy = (params.scaleY ?? 1) * (params.flipY ? -1 : 1)
  const rad = ((params.rotationDeg ?? 0) * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)

  let px = params.pivotX
  let py = params.pivotY
  if (px === undefined || py === undefined) {
    let sumX = 0
    let sumY = 0
    for (const p of points) {
      sumX += p.x
      sumY += p.y
    }
    px = points.length > 0 ? sumX / points.length : 0
    py = points.length > 0 ? sumY / points.length : 0
  }

  return points.map((p) => {
    const lx = (p.x - px!) * sx
    const ly = (p.y - py!) * sy
    const rx = lx * cos - ly * sin
    const ry = lx * sin + ly * cos
    return {
      ...p,
      x: px! + rx + dx,
      y: py! + ry + dy
    }
  })
}
