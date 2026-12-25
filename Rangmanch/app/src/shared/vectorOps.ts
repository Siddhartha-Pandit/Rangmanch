import { flattenSubpath } from './paths'
import type { PathData, PathNode, Subpath } from './schema'

export interface Vec2 {
  x: number
  y: number
}

export type PathfinderOp = 'unite' | 'subtract' | 'intersect' | 'exclude' | 'divide'

const EPS = 1e-4

export function pointInPolygon(pt: Vec2, poly: Vec2[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i]!.x
    const yi = poly[i]!.y
    const xj = poly[j]!.x
    const yj = poly[j]!.y
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi
    if (intersect) inside = !inside
  }
  return inside
}

export function pointInPolygons(pt: Vec2, polys: Vec2[][]): boolean {
  let count = 0
  for (const poly of polys) {
    if (pointInPolygon(pt, poly)) count++
  }
  return count % 2 === 1
}

export function polygonArea(poly: Vec2[]): number {
  let area = 0
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!
    const b = poly[(i + 1) % poly.length]!
    area += a.x * b.y - b.x * a.y
  }
  return area / 2
}

export function polygonCentroid(poly: Vec2[]): Vec2 {
  if (poly.length === 0) return { x: 0, y: 0 }
  let sx = 0
  let sy = 0
  for (const p of poly) {
    sx += p.x
    sy += p.y
  }
  return { x: sx / poly.length, y: sy / poly.length }
}

/**
 * Find a guaranteed interior point of a simple polygon using ray-casting at mid-Y.
 */
export function interiorPointOfPolygon(poly: Vec2[]): Vec2 {
  if (poly.length < 3) return polygonCentroid(poly)
  const ys = poly.map((p) => p.y).sort((a, b) => a - b)
  for (let k = 0; k < ys.length - 1; k++) {
    const y0 = ys[k]!
    const y1 = ys[k + 1]!
    if (y1 - y0 < 0.5) continue
    const ym = (y0 + y1) / 2
    const xs: number[] = []
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]!
      const b = poly[(i + 1) % poly.length]!
      if ((a.y <= ym && b.y > ym) || (b.y <= ym && a.y > ym)) {
        const t = (ym - a.y) / (b.y - a.y)
        xs.push(a.x + t * (b.x - a.x))
      }
    }
    xs.sort((a, b) => a - b)
    if (xs.length >= 2) {
      return { x: (xs[0]! + xs[1]!) / 2, y: ym }
    }
  }
  return polygonCentroid(poly)
}

export function pathToPolygons(path: PathData): Vec2[][] {
  const polys: Vec2[][] = []
  for (const sp of path.subpaths) {
    const pts = flattenSubpath(sp, path.widthProfile, path.stroke?.ends ?? 'round', 10)
    if (pts.length >= 3) {
      polys.push(pts.map((p) => ({ x: p.x, y: p.y })))
    }
  }
  return polys
}

export function polygonsToPathData(
  polys: Vec2[][],
  stroke: PathData['stroke'],
  fill: string | null,
  makeId: () => string
): PathData {
  const subpaths: Subpath[] = polys
    .filter((p) => p.length >= 3)
    .map((poly) => ({
      closed: true,
      nodes: poly.map(
        (pt): PathNode => ({
          id: makeId(),
          x: pt.x,
          y: pt.y,
          inX: 0,
          inY: 0,
          outX: 0,
          outY: 0,
          kind: 'corner'
        })
      )
    }))
  return {
    subpaths,
    stroke,
    fill,
    widthProfile: []
  }
}

interface Seg {
  a: Vec2
  b: Vec2
}

function segIntersection(s1: Seg, s2: Seg): { t: number; u: number; pt: Vec2 } | null {
  const dx1 = s1.b.x - s1.a.x
  const dy1 = s1.b.y - s1.a.y
  const dx2 = s2.b.x - s2.a.x
  const dy2 = s2.b.y - s2.a.y
  const denom = dx1 * dy2 - dy1 * dx2
  if (Math.abs(denom) < 1e-8) return null
  const rx = s2.a.x - s1.a.x
  const ry = s2.a.y - s1.a.y
  const t = (rx * dy2 - ry * dx2) / denom
  const u = (rx * dy1 - ry * dx1) / denom
  if (t >= -1e-6 && t <= 1 + 1e-6 && u >= -1e-6 && u <= 1 + 1e-6) {
    const tc = Math.max(0, Math.min(1, t))
    return {
      t: tc,
      u: Math.max(0, Math.min(1, u)),
      pt: { x: s1.a.x + tc * dx1, y: s1.a.y + tc * dy1 }
    }
  }
  return null
}

function ptKey(p: Vec2): string {
  return `${Math.round(p.x * 100)}:${Math.round(p.y * 100)}`
}

export interface PlanarRegion {
  polygon: Vec2[]
  interior: Vec2
  sourcePathIds: string[]
}

/**
 * Splits a set of closed/open paths at all intersections and extracts minimal bounded regions.
 */
export function extractPlanarRegions(
  items: Array<{ actionId: string; path: PathData }>
): PlanarRegion[] {
  const rawSegs: Array<{ seg: Seg; actionId: string }> = []
  const polysByPath = new Map<string, Vec2[][]>()

  for (const item of items) {
    const polys: Vec2[][] = []
    for (const sp of item.path.subpaths) {
      const pts = flattenSubpath(sp, [], 'round', 10)
      if (pts.length < 2) continue
      const polyPts = pts.map((p) => ({ x: p.x, y: p.y }))
      if (sp.closed && polyPts.length >= 3) polys.push(polyPts)
      const count = sp.closed ? polyPts.length : polyPts.length - 1
      for (let i = 0; i < count; i++) {
        const a = polyPts[i]!
        const b = polyPts[(i + 1) % polyPts.length]!
        if (Math.hypot(b.x - a.x, b.y - a.y) > EPS) {
          rawSegs.push({ seg: { a, b }, actionId: item.actionId })
        }
      }
    }
    polysByPath.set(item.actionId, polys)
  }

  if (rawSegs.length === 0) return []

  // Split every segment at all intersections (including collinear overlaps)
  const splitParams: number[][] = rawSegs.map(() => [0, 1])
  for (let i = 0; i < rawSegs.length; i++) {
    for (let j = i + 1; j < rawSegs.length; j++) {
      const s1 = rawSegs[i]!.seg
      const s2 = rawSegs[j]!.seg
      const hit = segIntersection(s1, s2)
      if (hit) {
        if (hit.t > EPS && hit.t < 1 - EPS) splitParams[i]!.push(hit.t)
        if (hit.u > EPS && hit.u < 1 - EPS) splitParams[j]!.push(hit.u)
      } else {
        // Check collinearity: cross product of (s2.a - s1.a) with (s1.b - s1.a)
        const dx1 = s1.b.x - s1.a.x
        const dy1 = s1.b.y - s1.a.y
        const len1 = Math.hypot(dx1, dy1)
        const dx2 = s2.b.x - s2.a.x
        const dy2 = s2.b.y - s2.a.y
        const len2 = Math.hypot(dx2, dy2)
        if (len1 > EPS && len2 > EPS) {
          const cross = Math.abs((s2.a.x - s1.a.x) * dy1 - (s2.a.y - s1.a.y) * dx1) / len1
          if (cross < 0.05) {
            const len1Sq = len1 * len1
            const len2Sq = len2 * len2
            for (const p of [s2.a, s2.b]) {
              const t = ((p.x - s1.a.x) * dx1 + (p.y - s1.a.y) * dy1) / len1Sq
              if (t > EPS && t < 1 - EPS) splitParams[i]!.push(t)
            }
            for (const p of [s1.a, s1.b]) {
              const u = ((p.x - s2.a.x) * dx2 + (p.y - s2.a.y) * dy2) / len2Sq
              if (u > EPS && u < 1 - EPS) splitParams[j]!.push(u)
            }
          }
        }
      }
    }
  }

  // Build planar graph vertices & undirected edges
  const vertices = new Map<string, Vec2>()
  const edgeSet = new Set<string>()
  const halfEdges: Array<{ u: string; v: string; angle: number; used: boolean }> = []
  const outMap = new Map<string, number[]>()

  const getVertex = (p: Vec2): string => {
    const k = ptKey(p)
    if (!vertices.has(k)) vertices.set(k, p)
    return k
  }

  for (let i = 0; i < rawSegs.length; i++) {
    const s = rawSegs[i]!.seg
    const ts = [...new Set(splitParams[i]!.map((t) => Math.round(t * 1e5) / 1e5))].sort((a, b) => a - b)
    for (let k = 0; k < ts.length - 1; k++) {
      const t0 = ts[k]!
      const t1 = ts[k + 1]!
      if (t1 - t0 < EPS) continue
      const p0 = { x: s.a.x + t0 * (s.b.x - s.a.x), y: s.a.y + t0 * (s.b.y - s.a.y) }
      const p1 = { x: s.a.x + t1 * (s.b.x - s.a.x), y: s.a.y + t1 * (s.b.y - s.a.y) }
      const u = getVertex(p0)
      const v = getVertex(p1)
      if (u === v) continue
      const ek = u < v ? `${u}|${v}` : `${v}|${u}`
      if (edgeSet.has(ek)) continue
      edgeSet.add(ek)

      const pu = vertices.get(u)!
      const pv = vertices.get(v)!
      const idx1 = halfEdges.length
      halfEdges.push({ u, v, angle: Math.atan2(pv.y - pu.y, pv.x - pu.x), used: false })
      const idx2 = halfEdges.length
      halfEdges.push({ u: v, v: u, angle: Math.atan2(pu.y - pv.y, pu.x - pv.x), used: false })

      if (!outMap.has(u)) outMap.set(u, [])
      if (!outMap.has(v)) outMap.set(v, [])
      outMap.get(u)!.push(idx1)
      outMap.get(v)!.push(idx2)
    }
  }

  // Sort outgoing half-edges CCW at each vertex
  for (const list of outMap.values()) {
    list.sort((a, b) => halfEdges[a]!.angle - halfEdges[b]!.angle)
  }

  const regions: PlanarRegion[] = []
  for (let startIdx = 0; startIdx < halfEdges.length; startIdx++) {
    if (halfEdges[startIdx]!.used) continue
    const cycle: Vec2[] = []
    let currIdx = startIdx
    let guard = 0
    let valid = true
    while (guard++ < halfEdges.length + 2) {
      const he = halfEdges[currIdx]!
      if (he.used) {
        if (currIdx === startIdx) break
        valid = false
        break
      }
      he.used = true
      cycle.push(vertices.get(he.u)!)

      const nextList = outMap.get(he.v)
      if (!nextList || nextList.length === 0) {
        valid = false
        break
      }
      const twinIdx = currIdx ^ 1
      const pos = nextList.indexOf(twinIdx)
      if (pos === -1) {
        valid = false
        break
      }
      // Next CCW face turn: previous in sorted outgoing list from he.v
      const nextPos = (pos - 1 + nextList.length) % nextList.length
      currIdx = nextList[nextPos]!
      if (currIdx === startIdx) break
    }

    if (!valid || cycle.length < 3) continue
    const area = polygonArea(cycle)
    // Keep only bounded (positive-area CCW) minimal faces; outer unbounded face has negative area
    if (area <= 1) continue
    const interior = interiorPointOfPolygon(cycle)
    const sourcePathIds: string[] = []
    for (const [aid, polys] of polysByPath.entries()) {
      if (polys.length > 0 && pointInPolygons(interior, polys)) {
        sourcePathIds.push(aid)
      }
    }
    regions.push({ polygon: cycle, interior, sourcePathIds })
  }
  return regions
}

export function mergeRegionCycles(selectedFaces: Vec2[][]): Vec2[][] {
  const directedEdges = new Map<string, { u: string; v: string }>()
  const pts = new Map<string, Vec2>()

  for (const face of selectedFaces) {
    for (let i = 0; i < face.length; i++) {
      const a = face[i]!
      const b = face[(i + 1) % face.length]!
      const u = ptKey(a)
      const v = ptKey(b)
      if (u === v) continue
      pts.set(u, a)
      pts.set(v, b)
      const revKey = `${v}->${u}`
      if (directedEdges.has(revKey)) {
        directedEdges.delete(revKey)
      } else {
        directedEdges.set(`${u}->${v}`, { u, v })
      }
    }
  }

  const nextByU = new Map<string, string[]>()
  for (const e of directedEdges.values()) {
    if (!nextByU.has(e.u)) nextByU.set(e.u, [])
    nextByU.get(e.u)!.push(e.v)
  }

  const loops: Vec2[][] = []
  while (directedEdges.size > 0) {
    const first = directedEdges.values().next().value!
    directedEdges.delete(`${first.u}->${first.v}`)
    const loop: Vec2[] = [pts.get(first.u)!]
    let curr = first.v
    let guard = 0
    while (curr !== first.u && guard++ < 10000) {
      loop.push(pts.get(curr)!)
      const candidates = nextByU.get(curr) ?? []
      const next = candidates.find((cand) => directedEdges.has(`${curr}->${cand}`))
      if (!next) break
      directedEdges.delete(`${curr}->${next}`)
      curr = next
    }
    if (loop.length >= 3) loops.push(loop)
  }
  return loops
}

export function booleanOpPaths(
  op: PathfinderOp,
  pathA: PathData,
  pathB: PathData,
  makeId: () => string
): PathData[] {
  const regions = extractPlanarRegions([
    { actionId: 'A', path: pathA },
    { actionId: 'B', path: pathB }
  ])

  const selected = regions.filter((r) => {
    const inA = r.sourcePathIds.includes('A')
    const inB = r.sourcePathIds.includes('B')
    switch (op) {
      case 'unite':
        return inA || inB
      case 'subtract':
        return inA && !inB
      case 'intersect':
        return inA && inB
      case 'exclude':
        return inA !== inB
      case 'divide':
        return inA || inB
    }
  })

  if (selected.length === 0) return []
  if (op === 'divide') {
    return selected.map((r) =>
      polygonsToPathData([r.polygon], pathA.stroke, pathA.fill, makeId)
    )
  }
  const merged = mergeRegionCycles(selected.map((r) => r.polygon))
  if (merged.length === 0) return []
  return [polygonsToPathData(merged, pathA.stroke, pathA.fill, makeId)]
}
