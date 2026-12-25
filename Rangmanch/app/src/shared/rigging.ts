import { evaluateKeyframeProperty } from './keyframes'
import type { Bone, Keyframe, Rig, StrokePoint, Weight } from './schema'

export interface WorldBone {
  bone: Bone
  startX: number
  startY: number
  endX: number
  endY: number
  worldAngleRad: number
}

export function wouldCreateBoneCycle(
  bones: Bone[],
  childId: string,
  candidateParentId: string | null
): boolean {
  if (candidateParentId === null) return false
  if (childId === candidateParentId) return true
  const map = new Map(bones.map((b) => [b.id, b]))
  let cursor: string | null = candidateParentId
  const visited = new Set<string>([childId])
  while (cursor !== null) {
    if (visited.has(cursor)) return true
    visited.add(cursor)
    cursor = map.get(cursor)?.parentId ?? null
  }
  return false
}

export function computeWorldBones(
  rig: Rig,
  keyframes: Keyframe[] = [],
  frame = 1,
  useRestPose = false
): Map<string, WorldBone> {
  const boneMap = new Map(rig.bones.map((b) => [b.id, b]))
  const result = new Map<string, WorldBone>()

  const resolve = (boneId: string, stack: Set<string>): WorldBone => {
    const existing = result.get(boneId)
    if (existing) return existing
    const bone = boneMap.get(boneId)!
    const localAngleDeg = useRestPose
      ? bone.angle
      : Number(
          evaluateKeyframeProperty(keyframes, 'bone', bone.id, 'rotation', frame, bone.angle)
        )

    let startX = bone.x
    let startY = bone.y
    let parentAngleRad = 0

    if (bone.parentId && boneMap.has(bone.parentId) && !stack.has(bone.parentId)) {
      stack.add(bone.id)
      const parentWorld = resolve(bone.parentId, stack)
      startX = parentWorld.endX
      startY = parentWorld.endY
      parentAngleRad = parentWorld.worldAngleRad
    }

    const worldAngleRad = parentAngleRad + (localAngleDeg * Math.PI) / 180
    const endX = startX + Math.cos(worldAngleRad) * bone.length
    const endY = startY + Math.sin(worldAngleRad) * bone.length

    const wb: WorldBone = { bone, startX, startY, endX, endY, worldAngleRad }
    result.set(bone.id, wb)
    return wb
  }

  for (const b of rig.bones) {
    resolve(b.id, new Set())
  }
  return result
}

function pointToSegmentDistance(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax
  const dy = by - ay
  const lenSq = dx * dx + dy * dy
  if (lenSq < 1e-6) return Math.hypot(px - ax, py - ay)
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq))
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

export function computeAutoWeights(
  rig: Rig,
  actionPoints: Array<{ actionId: string; points: StrokePoint[] }>,
  maxDistance = 120
): Weight[] {
  const restBones = computeWorldBones(rig, [], 1, true)
  const weights: Weight[] = []

  for (const { actionId, points } of actionPoints) {
    for (let i = 0; i < points.length; i++) {
      const pt = points[i]!
      const candidates: Array<{ boneId: string; w: number }> = []
      for (const wb of restBones.values()) {
        const dist = pointToSegmentDistance(pt.x, pt.y, wb.startX, wb.startY, wb.endX, wb.endY)
        if (dist <= maxDistance) {
          candidates.push({ boneId: wb.bone.id, w: 1 / (dist + 4) })
        }
      }
      if (candidates.length === 0) continue
      candidates.sort((a, b) => b.w - a.w)
      const top = candidates.slice(0, 4)
      const sum = top.reduce((acc, c) => acc + c.w, 0)
      weights.push({
        actionId,
        pointIndex: i,
        boneIds: top.map((c) => c.boneId),
        values: top.map((c) => c.w / sum)
      })
    }
  }
  return weights
}

export function deformStrokePoints(
  actionId: string,
  points: StrokePoint[],
  rig: Rig,
  weights: Weight[],
  keyframes: Keyframe[],
  frame: number
): StrokePoint[] {
  if (rig.bones.length === 0 || weights.length === 0) return points
  const restBones = computeWorldBones(rig, [], 1, true)
  const posedBones = computeWorldBones(rig, keyframes, frame, false)

  const weightByPoint = new Map<number, Weight>()
  for (const w of weights) {
    if (w.actionId === actionId && w.pointIndex !== undefined) {
      weightByPoint.set(w.pointIndex, w)
    }
  }

  return points.map((pt, idx) => {
    const w = weightByPoint.get(idx)
    if (!w || w.boneIds.length === 0) {
      // Strokes without weights stay still
      return pt
    }

    let outX = 0
    let outY = 0
    let totalW = 0

    for (let k = 0; k < w.boneIds.length; k++) {
      const bid = w.boneIds[k]!
      const bw = w.values[k] ?? 0
      const rb = restBones.get(bid)
      const pb = posedBones.get(bid)
      if (!rb || !pb || bw <= 0) continue

      const dAngle = pb.worldAngleRad - rb.worldAngleRad
      const cos = Math.cos(dAngle)
      const sin = Math.sin(dAngle)
      const lx = pt.x - rb.startX
      const ly = pt.y - rb.startY
      const tx = pb.startX + lx * cos - ly * sin
      const ty = pb.startY + lx * sin + ly * cos

      outX += tx * bw
      outY += ty * bw
      totalW += bw
    }

    if (totalW <= 0) return pt
    return {
      ...pt,
      x: outX / totalW,
      y: outY / totalW
    }
  })
}

/**
 * Simple 2D CCD Inverse Kinematics solver for posing a bone chain toward (targetX, targetY).
 * Returns updated bone angles in degrees.
 */
export function solveIkAngles(
  rig: Rig,
  effectorBoneId: string,
  targetX: number,
  targetY: number,
  iterations = 8
): Record<string, number> {
  const boneMap = new Map(rig.bones.map((b) => [b.id, { ...b }]))
  const chainIds: string[] = []
  let cursor: string | null = effectorBoneId
  while (cursor && boneMap.has(cursor)) {
    chainIds.push(cursor)
    cursor = boneMap.get(cursor)!.parentId
  }

  for (let iter = 0; iter < iterations; iter++) {
    for (const bid of chainIds) {
      const tempRig: Rig = { ...rig, bones: Array.from(boneMap.values()) }
      const world = computeWorldBones(tempRig, [], 1, true)
      const joint = world.get(bid)
      const effector = world.get(effectorBoneId)
      if (!joint || !effector) continue

      const toEffX = effector.endX - joint.startX
      const toEffY = effector.endY - joint.startY
      const toTargetX = targetX - joint.startX
      const toTargetY = targetY - joint.startY
      const aEff = Math.atan2(toEffY, toEffX)
      const aTarget = Math.atan2(toTargetY, toTargetX)
      const deltaDeg = ((aTarget - aEff) * 180) / Math.PI
      const b = boneMap.get(bid)!
      b.angle = b.angle + deltaDeg
    }
  }

  const angles: Record<string, number> = {}
  for (const [id, b] of boneMap.entries()) {
    angles[id] = b.angle
  }
  return angles
}
