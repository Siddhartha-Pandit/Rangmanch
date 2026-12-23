import { projectSchema, type Project } from './project'

export * from './primitives'
export * from './project'

export interface ValidationResult<T> {
  ok: true
  data: T
}

export interface ValidationFailure {
  ok: false
  errors: string[]
}

/**
 * Validates a full Project object against both Zod field constraints and
 * cross-record referential integrity rules from the Data Schema.
 */
export function validateProject(input: unknown): ValidationResult<Project> | ValidationFailure {
  const parsed = projectSchema.safeParse(input)
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`)
    }
  }

  const project = parsed.data
  const errors: string[] = []

  // 1. Every ID in layerOrder must exist in layers, and every layer must appear in layerOrder
  const seenLayerIds = new Set<string>()
  for (const layerId of project.layerOrder) {
    if (!project.layers[layerId]) {
      errors.push(`layerOrder references missing layer "${layerId}"`)
    }
    if (seenLayerIds.has(layerId)) {
      errors.push(`layerOrder contains duplicate layer "${layerId}"`)
    }
    seenLayerIds.add(layerId)
  }
  for (const layerId of Object.keys(project.layers)) {
    if (!seenLayerIds.has(layerId)) {
      errors.push(`layer "${layerId}" is missing from layerOrder`)
    }
  }

  // 2. Layer parentId, assetId, and rigId references
  for (const layer of Object.values(project.layers)) {
    if (layer.parentId !== null) {
      const parent = project.layers[layer.parentId]
      if (!parent) {
        errors.push(`layer "${layer.id}" references missing parentId "${layer.parentId}"`)
      } else if (parent.type !== 'group') {
        errors.push(`layer "${layer.id}" parentId "${layer.parentId}" is not a group layer`)
      } else if (parent.id === layer.id) {
        errors.push(`layer "${layer.id}" cannot be its own parent`)
      }
    }

    if (layer.assetId !== null && !project.assets[layer.assetId]) {
      errors.push(`layer "${layer.id}" references missing asset "${layer.assetId}"`)
    }

    if (layer.rigId !== null) {
      if (layer.type !== 'drawing') {
        errors.push(`non-drawing layer "${layer.id}" cannot have a rigId`)
      }
      if (!project.rigs[layer.rigId]) {
        errors.push(`layer "${layer.id}" references missing rig "${layer.rigId}"`)
      }
    }
  }

  // 3. Cels must belong to existing drawing layers and cannot overlap on the same layer
  const celsByLayer = new Map<string, Array<{ id: string; start: number; end: number }>>()
  for (const cel of Object.values(project.cels)) {
    const layer = project.layers[cel.layerId]
    if (!layer) {
      errors.push(`cel "${cel.id}" references missing layer "${cel.layerId}"`)
      continue
    }
    if (layer.type !== 'drawing') {
      errors.push(`cel "${cel.id}" cannot belong to non-drawing layer "${cel.layerId}"`)
    }
    const list = celsByLayer.get(cel.layerId) ?? []
    list.push({ id: cel.id, start: cel.startFrame, end: cel.startFrame + cel.holdFrames - 1 })
    celsByLayer.set(cel.layerId, list)
  }

  for (const [layerId, intervals] of celsByLayer.entries()) {
    intervals.sort((a, b) => a.start - b.start)
    for (let i = 1; i < intervals.length; i++) {
      const prev = intervals[i - 1]!
      const curr = intervals[i]!
      if (curr.start <= prev.end) {
        errors.push(`cels "${prev.id}" and "${curr.id}" overlap on layer "${layerId}"`)
      }
    }
  }

  // 4. Rigs: check bone parent references and detect loops
  for (const rig of Object.values(project.rigs)) {
    if (!project.layers[rig.layerId]) {
      errors.push(`rig "${rig.id}" references missing layer "${rig.layerId}"`)
    }
    const boneMap = new Map(rig.bones.map((b) => [b.id, b]))
    for (const bone of rig.bones) {
      if (bone.parentId !== null && !boneMap.has(bone.parentId)) {
        errors.push(`bone "${bone.id}" in rig "${rig.id}" references missing parent "${bone.parentId}"`)
      }
      const visited = new Set<string>()
      let cursor: string | null = bone.id
      while (cursor !== null) {
        if (visited.has(cursor)) {
          errors.push(`bone "${bone.id}" in rig "${rig.id}" has a parent cycle`)
          break
        }
        visited.add(cursor)
        cursor = boneMap.get(cursor)?.parentId ?? null
      }
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors }
  }

  return { ok: true, data: project }
}
