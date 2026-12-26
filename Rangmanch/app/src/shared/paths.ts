import type { PathData, PathNode, StrokePoint, Subpath } from './schema'
import type { VectorTransformParams } from './selection'

export function evalCubicBezier(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const mt = 1 - t
  return mt * mt * mt * p0 + 3 * mt * mt * t * p1 + 3 * mt * t * t * p2 + t * t * t * p3
}

export function evaluateWidthProfile(
  profile: Array<{ t: number; factor: number }>,
  t: number
): number {
  if (profile.length === 0) return 1
  if (profile.length === 1) return profile[0]!.factor
  const sorted = [...profile].sort((a, b) => a.t - b.t)
  const clamped = Math.max(0, Math.min(1, t))
  if (clamped <= sorted[0]!.t) return sorted[0]!.factor
  const last = sorted[sorted.length - 1]!
  if (clamped >= last.t) return last.factor
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i]!
    const b = sorted[i + 1]!
    if (clamped >= a.t && clamped <= b.t) {
      const span = Math.max(1e-6, b.t - a.t)
      const u = (clamped - a.t) / span
      return a.factor * (1 - u) + b.factor * u
    }
  }
  return 1
}

export function flattenSubpath(
  subpath: Subpath,
  widthProfile: Array<{ t: number; factor: number }> = [],
  ends: 'round' | 'butt' | 'tapered' = 'round',
  segmentsPerCurve = 14
): StrokePoint[] {
  const nodes = subpath.nodes
  if (nodes.length < 2) return []

  const segCount = subpath.closed ? nodes.length : nodes.length - 1
  const totalSamples = segCount * segmentsPerCurve
  const result: StrokePoint[] = []

  for (let s = 0; s < segCount; s++) {
    const n0 = nodes[s]!
    const n1 = nodes[(s + 1) % nodes.length]!
    const cp1x = n0.x + n0.outX
    const cp1y = n0.y + n0.outY
    const cp2x = n1.x + n1.inX
    const cp2y = n1.y + n1.inY

    const startStep = s === 0 ? 0 : 1
    for (let k = startStep; k <= segmentsPerCurve; k++) {
      const t = k / segmentsPerCurve
      const globalT = (s * segmentsPerCurve + k) / Math.max(1, totalSamples)
      let pressure = evaluateWidthProfile(widthProfile, globalT)
      if (ends === 'tapered') {
        const taper = Math.min(globalT * 5, (1 - globalT) * 5, 1)
        pressure *= Math.max(0.15, taper)
      }
      result.push({
        x: evalCubicBezier(n0.x, cp1x, cp2x, n1.x, t),
        y: evalCubicBezier(n0.y, cp1y, cp2y, n1.y, t),
        pressure: Math.max(0.1, Math.min(1, pressure)),
        tiltX: 0,
        tiltY: 0,
        time: globalT * 100
      })
    }
  }
  return result
}

export function subpathToSvgD(subpath: Subpath): string {
  const nodes = subpath.nodes
  if (nodes.length < 2) return ''
  const parts: string[] = [`M ${nodes[0]!.x.toFixed(2)} ${nodes[0]!.y.toFixed(2)}`]
  const segCount = subpath.closed ? nodes.length : nodes.length - 1

  for (let s = 0; s < segCount; s++) {
    const n0 = nodes[s]!
    const n1 = nodes[(s + 1) % nodes.length]!
    parts.push(
      `C ${(n0.x + n0.outX).toFixed(2)} ${(n0.y + n0.outY).toFixed(2)}, ${(n1.x + n1.inX).toFixed(2)} ${(n1.y + n1.inY).toFixed(2)}, ${n1.x.toFixed(2)} ${n1.y.toFixed(2)}`
    )
  }
  if (subpath.closed) parts.push('Z')
  return parts.join(' ')
}

export function pathToSvgD(path: PathData): string {
  return path.subpaths.map(subpathToSvgD).filter(Boolean).join(' ')
}

export function getPathBounds(path: PathData): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const sp of path.subpaths) {
    for (const n of sp.nodes) {
      if (n.x < minX) minX = n.x
      if (n.y < minY) minY = n.y
      if (n.x > maxX) maxX = n.x
      if (n.y > maxY) maxY = n.y
    }
    const pts = flattenSubpath(sp, path.widthProfile, path.stroke?.ends ?? 'round', 12)
    for (const p of pts) {
      if (p.x < minX) minX = p.x
      if (p.y < minY) minY = p.y
      if (p.x > maxX) maxX = p.x
      if (p.y > maxY) maxY = p.y
    }
  }
  if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: 0, maxY: 0 }
  const strokePad = (path.stroke?.size ?? 0) / 2
  return {
    minX: minX - strokePad,
    minY: minY - strokePad,
    maxX: maxX + strokePad,
    maxY: maxY + strokePad
  }
}

function pointToSegDistSq(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax
  const dy = by - ay
  const lenSq = dx * dx + dy * dy
  if (lenSq < 1e-6) return (px - ax) * (px - ax) + (py - ay) * (py - ay)
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq))
  const cx = ax + t * dx
  const cy = ay + t * dy
  return (px - cx) * (px - cx) + (py - cy) * (py - cy)
}

export function hitTestPath(path: PathData, x: number, y: number, tolerance = 14): boolean {
  const effTol = Math.max(tolerance, (path.stroke?.size ?? 0) / 2 + 4)
  const tolSq = effTol * effTol
  for (const sp of path.subpaths) {
    const pts = flattenSubpath(sp, [], 'round', 12)
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]!
      const dx = a.x - x
      const dy = a.y - y
      if (dx * dx + dy * dy <= tolSq) return true
      if (i > 0) {
        const prev = pts[i - 1]!
        if (pointToSegDistSq(x, y, prev.x, prev.y, a.x, a.y) <= tolSq) return true
      }
    }
    if (path.fill && sp.closed && pts.length >= 3) {
      let inside = false
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const xi = pts[i]!.x
        const yi = pts[i]!.y
        const xj = pts[j]!.x
        const yj = pts[j]!.y
        const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi
        if (intersect) inside = !inside
      }
      if (inside) return true
    }
  }
  return false
}

export interface OrientedBounds {
  cx: number
  cy: number
  width: number
  height: number
  angleDeg: number
  corners: [
    { x: number; y: number },
    { x: number; y: number },
    { x: number; y: number },
    { x: number; y: number }
  ]
}

export function getOrientedPathsBounds(paths: PathData[], overrideAngleDeg?: number): OrientedBounds {
  if (paths.length === 0) {
    return {
      cx: 0,
      cy: 0,
      width: 0,
      height: 0,
      angleDeg: 0,
      corners: [
        { x: 0, y: 0 },
        { x: 0, y: 0 },
        { x: 0, y: 0 },
        { x: 0, y: 0 }
      ]
    }
  }
  const angleDeg = overrideAngleDeg ?? paths[0]!.boxAngleDeg ?? 0
  const rad = (angleDeg * Math.PI) / 180
  const cosN = Math.cos(-rad)
  const sinN = Math.sin(-rad)
  const cosP = Math.cos(rad)
  const sinP = Math.sin(rad)

  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  let maxStrokePad = 0

  for (const path of paths) {
    maxStrokePad = Math.max(maxStrokePad, (path.stroke?.size ?? 0) / 2)
    for (const sp of path.subpaths) {
      const pts = flattenSubpath(sp, path.widthProfile, path.stroke?.ends ?? 'round', 12)
      for (const p of pts) {
        const lx = p.x * cosN - p.y * sinN
        const ly = p.x * sinN + p.y * cosN
        if (lx < minX) minX = lx
        if (ly < minY) minY = ly
        if (lx > maxX) maxX = lx
        if (ly > maxY) maxY = ly
      }
    }
  }
  if (!Number.isFinite(minX)) {
    return getOrientedPathsBounds([], 0)
  }
  minX -= maxStrokePad
  minY -= maxStrokePad
  maxX += maxStrokePad
  maxY += maxStrokePad

  const lcx = (minX + maxX) / 2
  const lcy = (minY + maxY) / 2
  const toWorld = (lx: number, ly: number): { x: number; y: number } => ({
    x: lx * cosP - ly * sinP,
    y: lx * sinP + ly * cosP
  })

  return {
    cx: lcx * cosP - lcy * sinP,
    cy: lcx * sinP + lcy * cosP,
    width: Math.max(4, maxX - minX),
    height: Math.max(4, maxY - minY),
    angleDeg,
    corners: [
      toWorld(minX, minY),
      toWorld(maxX, minY),
      toWorld(maxX, maxY),
      toWorld(minX, maxY)
    ]
  }
}

export function getSelectionBoxGroups(
  paths: Record<string, PathData>,
  selectedIds: string[]
): string[][] {
  const groups = new Map<string, string[]>()
  const result: string[][] = []
  for (const id of selectedIds) {
    const p = paths[id]
    if (!p) continue
    if (p.groupId) {
      let arr = groups.get(p.groupId)
      if (!arr) {
        arr = []
        groups.set(p.groupId, arr)
        result.push(arr)
      }
      arr.push(id)
    } else {
      result.push([id])
    }
  }
  return result
}

export function transformPathData(path: PathData, params: VectorTransformParams): PathData {
  const dx = params.dx ?? 0
  const dy = params.dy ?? 0
  const sx = (params.scaleX ?? 1) * (params.flipX ? -1 : 1)
  const sy = (params.scaleY ?? 1) * (params.flipY ? -1 : 1)
  const rotDeg = params.rotationDeg ?? 0
  const rad = (rotDeg * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)

  const boxAngle = path.boxAngleDeg ?? 0
  const scaleInBoxSpace = (sx !== 1 || sy !== 1) && Math.abs(boxAngle) > 1e-4
  const boxRad = (boxAngle * Math.PI) / 180
  const bCosN = Math.cos(-boxRad)
  const bSinN = Math.sin(-boxRad)
  const bCosP = Math.cos(boxRad)
  const bSinP = Math.sin(boxRad)

  const bounds = getPathBounds(path)
  const px = params.pivotX ?? (bounds.minX + bounds.maxX) / 2
  const py = params.pivotY ?? (bounds.minY + bounds.maxY) / 2

  const xformVec = (vx: number, vy: number): [number, number] => {
    let lx: number
    let ly: number
    if (scaleInBoxSpace) {
      const bx = vx * bCosN - vy * bSinN
      const by = vx * bSinN + vy * bCosN
      const sbx = bx * sx
      const sby = by * sy
      lx = sbx * bCosP - sby * bSinP
      ly = sbx * bSinP + sby * bCosP
    } else {
      lx = vx * sx
      ly = vy * sy
    }
    return [lx * cos - ly * sin, lx * sin + ly * cos]
  }

  let nextRotationCenter = path.rotationCenter
  if (path.rotationCenter) {
    const [rcx, rcy] = xformVec(path.rotationCenter.x - px, path.rotationCenter.y - py)
    nextRotationCenter = { x: px + rcx + dx, y: py + rcy + dy }
  }

  const nextBoxAngle =
    rotDeg !== 0
      ? boxAngle + rotDeg
      : params.flipX || params.flipY
        ? -boxAngle
        : path.boxAngleDeg

  const shouldScaleStroke = params.scaleStrokeWidth === true
  const absSx = Math.abs(sx)
  const absSy = Math.abs(sy)
  const nextStroke =
    shouldScaleStroke && path.stroke && (absSx !== 1 || absSy !== 1)
      ? {
          ...path.stroke,
          size: Math.max(0.5, Number((path.stroke.size * Math.sqrt(absSx * absSy)).toFixed(2)))
        }
      : path.stroke

  return {
    ...path,
    ...(nextBoxAngle !== undefined ? { boxAngleDeg: nextBoxAngle } : {}),
    rotationCenter: nextRotationCenter,
    stroke: nextStroke,
    subpaths: path.subpaths.map((sp) => ({
      ...sp,
      nodes: sp.nodes.map((n) => {
        const [rx, ry] = xformVec(n.x - px, n.y - py)
        const [inX, inY] = xformVec(n.inX, n.inY)
        const [outX, outY] = xformVec(n.outX, n.outY)
        return {
          ...n,
          x: px + rx + dx,
          y: py + ry + dy,
          inX,
          inY,
          outX,
          outY
        }
      })
    }))
  }
}

export function insertNodeInSubpath(
  subpath: Subpath,
  segIndex: number,
  t = 0.5,
  newNodeId = globalThis.crypto.randomUUID()
): Subpath {
  const nodes = [...subpath.nodes]
  if (segIndex < 0 || segIndex >= nodes.length) return subpath
  const nextIdx = (segIndex + 1) % nodes.length
  const n0 = nodes[segIndex]!
  const n1 = nodes[nextIdx]!

  const p0x = n0.x
  const p0y = n0.y
  const p1x = n0.x + n0.outX
  const p1y = n0.y + n0.outY
  const p2x = n1.x + n1.inX
  const p2y = n1.y + n1.inY
  const p3x = n1.x
  const p3y = n1.y

  const lerp = (a: number, b: number): number => a + (b - a) * t
  const q0x = lerp(p0x, p1x)
  const q0y = lerp(p0y, p1y)
  const q1x = lerp(p1x, p2x)
  const q1y = lerp(p1y, p2y)
  const q2x = lerp(p2x, p3x)
  const q2y = lerp(p2y, p3y)

  const r0x = lerp(q0x, q1x)
  const r0y = lerp(q0y, q1y)
  const r1x = lerp(q1x, q2x)
  const r1y = lerp(q1y, q2y)

  const sx = lerp(r0x, r1x)
  const sy = lerp(r0y, r1y)

  nodes[segIndex] = { ...n0, outX: q0x - n0.x, outY: q0y - n0.y }
  nodes[nextIdx] = { ...n1, inX: q2x - n1.x, inY: q2y - n1.y }
  const inserted: PathNode = {
    id: newNodeId,
    x: sx,
    y: sy,
    inX: r0x - sx,
    inY: r0y - sy,
    outX: r1x - sx,
    outY: r1y - sy,
    kind: 'smooth'
  }
  nodes.splice(segIndex + 1, 0, inserted)
  return { ...subpath, nodes }
}

export function setNodeKind(node: PathNode, kind: 'corner' | 'smooth'): PathNode {
  if (kind === 'corner') {
    return { ...node, kind: 'corner' }
  }
  const outLen = Math.hypot(node.outX, node.outY)
  const inLen = Math.hypot(node.inX, node.inY)
  if (outLen > 0.01) {
    const scale = (inLen > 0.01 ? inLen : outLen) / outLen
    return {
      ...node,
      kind: 'smooth',
      inX: -node.outX * scale,
      inY: -node.outY * scale
    }
  }
  if (inLen > 0.01) {
    return {
      ...node,
      kind: 'smooth',
      outX: -node.inX,
      outY: -node.inY
    }
  }
  return { ...node, kind: 'smooth', inX: -20, inY: 0, outX: 20, outY: 0 }
}

export function breakSubpathAtNode(subpath: Subpath, nodeId: string): Subpath[] {
  const idx = subpath.nodes.findIndex((n) => n.id === nodeId)
  if (idx === -1) return [subpath]
  if (subpath.closed) {
    const rotated = [...subpath.nodes.slice(idx), ...subpath.nodes.slice(0, idx)]
    return [{ closed: false, nodes: rotated }]
  }
  if (idx === 0 || idx === subpath.nodes.length - 1) return [subpath]
  const left = subpath.nodes.slice(0, idx + 1)
  const right = subpath.nodes.slice(idx)
  const out: Subpath[] = []
  if (left.length >= 2) out.push({ closed: false, nodes: left })
  if (right.length >= 2) out.push({ closed: false, nodes: right })
  return out
}

export function deleteNodeKeepShape(subpath: Subpath, nodeId: string): Subpath | null {
  const nodes = [...subpath.nodes]
  const idx = nodes.findIndex((n) => n.id === nodeId)
  if (idx === -1) return subpath
  if (nodes.length <= 2) return null

  const b = nodes[idx]!
  const hasPrev = subpath.closed || idx > 0
  const hasNext = subpath.closed || idx < nodes.length - 1

  if (hasPrev && hasNext) {
    const prevIdx = (idx - 1 + nodes.length) % nodes.length
    const nextIdx = (idx + 1) % nodes.length
    const a = nodes[prevIdx]!
    const c = nodes[nextIdx]!

    // Cubic Bezier at t=0.5: B = (A + 3*P1 + 3*P2 + C)/8 => P1 + P2 = (8*B - A - C)/3
    // Keep A.out and C.in directions if non-zero, otherwise distribute offset from chord midpoint
    const midX = (a.x + c.x) / 2
    const midY = (a.y + c.y) / 2
    const shiftX = (4 / 3) * (b.x - midX)
    const shiftY = (4 / 3) * (b.y - midY)

    const aOutLen = Math.hypot(a.outX, a.outY)
    const cInLen = Math.hypot(c.inX, c.inY)
    if (aOutLen > 0.5 || cInLen > 0.5) {
      nodes[prevIdx] = {
        ...a,
        outX: a.outX * 1.5 + shiftX * 0.35,
        outY: a.outY * 1.5 + shiftY * 0.35
      }
      nodes[nextIdx] = {
        ...c,
        inX: c.inX * 1.5 + shiftX * 0.35,
        inY: c.inY * 1.5 + shiftY * 0.35
      }
    } else if (Math.hypot(shiftX, shiftY) > 1) {
      nodes[prevIdx] = { ...a, outX: shiftX * 0.5, outY: shiftY * 0.5 }
      nodes[nextIdx] = { ...c, inX: shiftX * 0.5, inY: shiftY * 0.5 }
    }
  }

  nodes.splice(idx, 1)
  if (nodes.length < 2) return null
  return { ...subpath, nodes }
}

export function deleteSegmentInSubpath(
  subpath: Subpath,
  segmentIndex: number
): { subpaths: Subpath[]; openedClosedShape: boolean } {
  const n = subpath.nodes.length
  if (n < 2) return { subpaths: [], openedClosedShape: false }

  if (subpath.closed) {
    if (segmentIndex < 0 || segmentIndex >= n) {
      return { subpaths: [subpath], openedClosedShape: false }
    }
    const nextIdx = (segmentIndex + 1) % n
    const rotated = [...subpath.nodes.slice(nextIdx), ...subpath.nodes.slice(0, nextIdx)]
    return {
      subpaths: rotated.length >= 2 ? [{ closed: false, nodes: rotated }] : [],
      openedClosedShape: true
    }
  }

  if (segmentIndex < 0 || segmentIndex >= n - 1) {
    return { subpaths: [subpath], openedClosedShape: false }
  }
  const left = subpath.nodes.slice(0, segmentIndex + 1)
  const right = subpath.nodes.slice(segmentIndex + 1)
  const out: Subpath[] = []
  if (left.length >= 2) out.push({ closed: false, nodes: left })
  if (right.length >= 2) out.push({ closed: false, nodes: right })
  return { subpaths: out, openedClosedShape: false }
}

export interface NodeSnapHit {
  actionId: string
  subpathIndex: number
  nodeIndex: number
  node: PathNode
  isEndpoint: boolean
}

export function findNearestNodeSnap(
  items: Array<{ actionId: string; path: PathData }>,
  x: number,
  y: number,
  threshold: number,
  excludeNodeId?: string
): NodeSnapHit | null {
  let best: NodeSnapHit | null = null
  let bestDist = threshold
  for (const item of items) {
    for (let si = 0; si < item.path.subpaths.length; si++) {
      const sp = item.path.subpaths[si]!
      for (let ni = 0; ni < sp.nodes.length; ni++) {
        const node = sp.nodes[ni]!
        if (excludeNodeId && node.id === excludeNodeId) continue
        const d = Math.hypot(node.x - x, node.y - y)
        if (d <= bestDist) {
          bestDist = d
          const isEndpoint = !sp.closed && (ni === 0 || ni === sp.nodes.length - 1)
          best = { actionId: item.actionId, subpathIndex: si, nodeIndex: ni, node, isEndpoint }
        }
      }
    }
  }
  return best
}

export interface SegmentHit {
  actionId: string
  subpathIndex: number
  segmentIndex: number
  t: number
  x: number
  y: number
}

export function findNearestSegmentHit(
  items: Array<{ actionId: string; path: PathData }>,
  x: number,
  y: number,
  threshold: number
): SegmentHit | null {
  let best: SegmentHit | null = null
  let bestDist = threshold
  const steps = 16

  for (const item of items) {
    for (let si = 0; si < item.path.subpaths.length; si++) {
      const sp = item.path.subpaths[si]!
      const segCount = sp.closed ? sp.nodes.length : sp.nodes.length - 1
      for (let seg = 0; seg < segCount; seg++) {
        const n0 = sp.nodes[seg]!
        const n1 = sp.nodes[(seg + 1) % sp.nodes.length]!
        for (let k = 0; k <= steps; k++) {
          const t = k / steps
          const px = evalCubicBezier(n0.x, n0.x + n0.outX, n1.x + n1.inX, n1.x, t)
          const py = evalCubicBezier(n0.y, n0.y + n0.outY, n1.y + n1.inY, n1.y, t)
          const d = Math.hypot(px - x, py - y)
          if (d <= bestDist) {
            bestDist = d
            best = { actionId: item.actionId, subpathIndex: si, segmentIndex: seg, t, x: px, y: py }
          }
        }
      }
    }
  }
  return best
}

export function createRectPath(
  x: number,
  y: number,
  width: number,
  height: number,
  stroke: PathData['stroke'],
  fill: string | null,
  makeId: () => string
): PathData {
  const x0 = Math.min(x, x + width)
  const y0 = Math.min(y, y + height)
  const w = Math.abs(width)
  const h = Math.abs(height)
  return {
    subpaths: [
      {
        closed: true,
        nodes: [
          { id: makeId(), x: x0, y: y0, inX: 0, inY: 0, outX: 0, outY: 0, kind: 'corner' },
          { id: makeId(), x: x0 + w, y: y0, inX: 0, inY: 0, outX: 0, outY: 0, kind: 'corner' },
          { id: makeId(), x: x0 + w, y: y0 + h, inX: 0, inY: 0, outX: 0, outY: 0, kind: 'corner' },
          { id: makeId(), x: x0, y: y0 + h, inX: 0, inY: 0, outX: 0, outY: 0, kind: 'corner' }
        ]
      }
    ],
    stroke,
    fill,
    widthProfile: []
  }
}

export function createEllipsePath(
  x: number,
  y: number,
  width: number,
  height: number,
  stroke: PathData['stroke'],
  fill: string | null,
  makeId: () => string
): PathData {
  const x0 = Math.min(x, x + width)
  const y0 = Math.min(y, y + height)
  const rx = Math.abs(width) / 2
  const ry = Math.abs(height) / 2
  const cx = x0 + rx
  const cy = y0 + ry
  const k = 0.5522847498
  const kx = rx * k
  const ky = ry * k
  return {
    subpaths: [
      {
        closed: true,
        nodes: [
          { id: makeId(), x: cx, y: cy - ry, inX: -kx, inY: 0, outX: kx, outY: 0, kind: 'smooth' },
          { id: makeId(), x: cx + rx, y: cy, inX: 0, inY: -ky, outX: 0, outY: ky, kind: 'smooth' },
          { id: makeId(), x: cx, y: cy + ry, inX: kx, inY: 0, outX: -kx, outY: 0, kind: 'smooth' },
          { id: makeId(), x: cx - rx, y: cy, inX: 0, inY: ky, outX: 0, outY: -ky, kind: 'smooth' }
        ]
      }
    ],
    stroke,
    fill,
    widthProfile: []
  }
}

export function createPolygonPath(
  x: number,
  y: number,
  width: number,
  height: number,
  sides: number,
  stroke: PathData['stroke'],
  fill: string | null,
  makeId: () => string
): PathData {
  const n = Math.max(3, Math.round(sides))
  const x0 = Math.min(x, x + width)
  const y0 = Math.min(y, y + height)
  const rx = Math.abs(width) / 2
  const ry = Math.abs(height) / 2
  const cx = x0 + rx
  const cy = y0 + ry
  const nodes: PathNode[] = []
  for (let i = 0; i < n; i++) {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / n
    nodes.push({
      id: makeId(),
      x: cx + rx * Math.cos(angle),
      y: cy + ry * Math.sin(angle),
      inX: 0,
      inY: 0,
      outX: 0,
      outY: 0,
      kind: 'corner'
    })
  }
  return {
    subpaths: [{ closed: true, nodes }],
    stroke,
    fill,
    widthProfile: []
  }
}

function perpDistance(
  p: { x: number; y: number },
  a: { x: number; y: number },
  b: { x: number; y: number }
): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const lenSq = dx * dx + dy * dy
  if (lenSq < 1e-6) return Math.hypot(p.x - a.x, p.y - a.y)
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

function simplifyPoints(points: Array<{ x: number; y: number }>, tolerance: number): Array<{ x: number; y: number }> {
  if (points.length <= 2) return points
  let maxDist = 0
  let maxIdx = 0
  const first = points[0]!
  const last = points[points.length - 1]!
  for (let i = 1; i < points.length - 1; i++) {
    const d = perpDistance(points[i]!, first, last)
    if (d > maxDist) {
      maxDist = d
      maxIdx = i
    }
  }
  if (maxDist > tolerance) {
    const left = simplifyPoints(points.slice(0, maxIdx + 1), tolerance)
    const right = simplifyPoints(points.slice(maxIdx), tolerance)
    return [...left.slice(0, -1), ...right]
  }
  return [first, last]
}

export function fitPathFromPoints(
  points: StrokePoint[],
  stroke: PathData['stroke'],
  makeId: () => string,
  tolerance = 3.5
): PathData {
  const simplified = simplifyPoints(points, tolerance)
  const safePts = simplified.length >= 2 ? simplified : points.slice(0, 2)
  const nodes: PathNode[] = safePts.map((pt, idx) => {
    const prev = safePts[Math.max(0, idx - 1)]!
    const next = safePts[Math.min(safePts.length - 1, idx + 1)]!
    const tx = (next.x - prev.x) * 0.2
    const ty = (next.y - prev.y) * 0.2
    const isEndpoint = idx === 0 || idx === safePts.length - 1
    return {
      id: makeId(),
      x: pt.x,
      y: pt.y,
      inX: isEndpoint ? 0 : -tx,
      inY: isEndpoint ? 0 : -ty,
      outX: isEndpoint ? 0 : tx,
      outY: isEndpoint ? 0 : ty,
      kind: isEndpoint ? 'corner' : 'smooth'
    }
  })

  const pressures = points.map((p) => p.pressure ?? 1)
  const minP = Math.min(...pressures)
  const maxP = Math.max(...pressures)
  const widthProfile =
    maxP - minP > 0.15 && points.length >= 4
      ? [0, 0.25, 0.5, 0.75, 1].map((t) => {
        const idx = Math.min(points.length - 1, Math.round(t * (points.length - 1)))
        return { t, factor: Math.max(0.2, Math.min(2, points[idx]!.pressure ?? 1)) }
      })
      : []

  return {
    subpaths: [{ closed: false, nodes }],
    stroke,
    fill: null,
    widthProfile
  }
}

export function findNeighboringSegments(subpath: Subpath, selectedNodeIds: Set<string>): number[] {
  const n = subpath.nodes.length
  if (n < 2) return []
  const segCount = subpath.closed ? n : n - 1
  const segs: number[] = []
  for (let s = 0; s < segCount; s++) {
    const a = subpath.nodes[s]!
    const b = subpath.nodes[(s + 1) % n]!
    if (selectedNodeIds.has(a.id) && selectedNodeIds.has(b.id)) {
      segs.push(s)
    }
  }
  return segs
}

export function insertMidpointsInSelectedSegments(
  subpath: Subpath,
  selectedNodeIds: Set<string>,
  makeId: () => string
): { subpath: Subpath; insertedIds: string[] } {
  const segs = findNeighboringSegments(subpath, selectedNodeIds)
  if (segs.length === 0) return { subpath, insertedIds: [] }
  let current = subpath
  const insertedIds: string[] = []
  // Insert in reverse order so earlier segment indices remain valid
  for (let i = segs.length - 1; i >= 0; i--) {
    const nid = makeId()
    insertedIds.unshift(nid)
    current = insertNodeInSubpath(
      current,
      segs[i]!,
      0.5,
      nid as `${string}-${string}-${string}-${string}-${string}`
    )
  }
  return { subpath: current, insertedIds }
}

export function bendSegmentInSubpath(
  subpath: Subpath,
  segIndex: number,
  t: number,
  dx: number,
  dy: number
): Subpath {
  const nodes = [...subpath.nodes]
  const n = nodes.length
  const segCount = subpath.closed ? n : n - 1
  if (segIndex < 0 || segIndex >= segCount) return subpath
  const nextIdx = (segIndex + 1) % n
  const n0 = nodes[segIndex]!
  const n1 = nodes[nextIdx]!

  const tc = Math.max(0.1, Math.min(0.9, t))
  const mt = 1 - tc
  const w1 = 3 * mt * mt * tc
  const w2 = 3 * mt * tc * tc
  const denom = Math.max(1e-5, w1 * w1 + w2 * w2)

  const dp1x = (w1 / denom) * dx
  const dp1y = (w1 / denom) * dy
  const dp2x = (w2 / denom) * dx
  const dp2y = (w2 / denom) * dy

  nodes[segIndex] = {
    ...n0,
    outX: n0.outX + dp1x,
    outY: n0.outY + dp1y
  }
  nodes[nextIdx] = {
    ...n1,
    inX: n1.inX + dp2x,
    inY: n1.inY + dp2y
  }
  return { ...subpath, nodes }
}

export function setSegmentKindInSubpath(
  subpath: Subpath,
  segIndex: number,
  kind: 'straight' | 'curve'
): Subpath {
  const nodes = [...subpath.nodes]
  const n = nodes.length
  const segCount = subpath.closed ? n : n - 1
  if (segIndex < 0 || segIndex >= segCount) return subpath
  const nextIdx = (segIndex + 1) % n
  const n0 = nodes[segIndex]!
  const n1 = nodes[nextIdx]!

  if (kind === 'straight') {
    nodes[segIndex] = { ...n0, outX: 0, outY: 0 }
    nodes[nextIdx] = { ...n1, inX: 0, inY: 0 }
    return { ...subpath, nodes }
  }

  const vx = (n1.x - n0.x) / 3
  const vy = (n1.y - n0.y) / 3
  const outZero = Math.hypot(n0.outX, n0.outY) < 0.01
  const inZero = Math.hypot(n1.inX, n1.inY) < 0.01
  nodes[segIndex] = outZero ? { ...n0, outX: vx, outY: vy } : n0
  nodes[nextIdx] = inZero ? { ...n1, inX: -vx, inY: -vy } : n1
  return { ...subpath, nodes }
}

export function boundsInsideRect(
  bounds: { minX: number; minY: number; maxX: number; maxY: number },
  rect: { x: number; y: number; width: number; height: number }
): boolean {
  return (
    bounds.minX >= rect.x &&
    bounds.maxX <= rect.x + rect.width &&
    bounds.minY >= rect.y &&
    bounds.maxY <= rect.y + rect.height
  )
}

export function isSubpathClosed(sp: Subpath): boolean {
  if (sp.nodes.length < 3) return false
  if (sp.closed) return true
  const first = sp.nodes[0]!
  const last = sp.nodes[sp.nodes.length - 1]!
  return Math.hypot(first.x - last.x, first.y - last.y) <= 2.5
}

export function pointInPathFill(path: PathData, x: number, y: number): boolean {
  let inside = false
  for (const sp of path.subpaths) {
    if (!isSubpathClosed(sp)) continue
    const pts = flattenSubpath({ ...sp, closed: true })
    if (pts.length < 3) continue
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i]!.x
      const yi = pts[i]!.y
      const xj = pts[j]!.x
      const yj = pts[j]!.y
      const intersect =
        yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-9) + xi
      if (intersect) inside = !inside
    }
  }
  return inside
}
