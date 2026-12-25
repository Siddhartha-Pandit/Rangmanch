import { createHash } from 'crypto'
import { unzipSync, zipSync, type Zippable } from 'fflate'
import { z } from 'zod'
import {
  drawingActionSchema,
  manifestSchema,
  pathDataSchema,
  regionFillSchema,
  rigSchema,
  textDataSchema,
  validateProject,
  weightSchema,
  type DrawingAction,
  type Manifest,
  type PathData,
  type Project,
  type RegionFill,
  type Rig,
  type StrokePoint,
  type TextData,
  type Weight
} from '../../shared/schema'

export const RGM_MIMETYPE = 'application/x-rangmanch'
export const RGM_SCHEMA_VERSION = 2
export const MAX_ENTRY_BYTES = 256 * 1024 * 1024 // 256 MB per entry
export const MAX_TOTAL_BYTES = 1024 * 1024 * 1024 // 1 GB total uncompressed

const FLOATS_PER_POINT = 6

const celActionsFileSchema = z.object({
  celId: z.string().uuid(),
  actions: z.array(drawingActionSchema)
})

function sha256Hex(data: Uint8Array): string {
  return createHash('sha256').update(data).digest('hex')
}

function encodePointsBin(points: StrokePoint[]): Uint8Array {
  const floats = new Float32Array(points.length * FLOATS_PER_POINT)
  for (let i = 0; i < points.length; i++) {
    const p = points[i]!
    const base = i * FLOATS_PER_POINT
    floats[base] = p.x
    floats[base + 1] = p.y
    floats[base + 2] = p.pressure
    floats[base + 3] = p.tiltX
    floats[base + 4] = p.tiltY
    floats[base + 5] = p.time
  }
  return new Uint8Array(floats.buffer, floats.byteOffset, floats.byteLength)
}

function decodePointsBin(bytes: Uint8Array, offset: number, count: number): StrokePoint[] {
  const byteStart = offset * FLOATS_PER_POINT * 4
  const byteEnd = byteStart + count * FLOATS_PER_POINT * 4
  if (byteStart < 0 || byteEnd > bytes.byteLength) {
    throw new Error('Corrupt cel binary point range')
  }
  const slice = bytes.slice(byteStart, byteEnd)
  const floats = new Float32Array(slice.buffer)
  const result: StrokePoint[] = []
  for (let i = 0; i < count; i++) {
    const base = i * FLOATS_PER_POINT
    result.push({
      x: floats[base]!,
      y: floats[base + 1]!,
      pressure: floats[base + 2]!,
      tiltX: floats[base + 3]!,
      tiltY: floats[base + 4]!,
      time: floats[base + 5]!
    })
  }
  return result
}

function isSafeArchivePath(entryPath: string): boolean {
  if (!entryPath || entryPath.startsWith('/') || entryPath.startsWith('\\')) {
    return false
  }
  if (entryPath.includes('..') || entryPath.includes('\\') || entryPath.includes('\0')) {
    return false
  }
  return true
}

export function serializeRgmArchive(project: Project, appVersion = '0.1.0'): Uint8Array {
  const validated = validateProject(project)
  if (!validated.ok) {
    throw new Error(`Cannot save invalid project: ${validated.errors.join('; ')}`)
  }

  const encoder = new TextEncoder()
  const files: Zippable = {}
  const manifestEntries: Manifest['files'] = []

  const addEntry = (path: string, data: Uint8Array, uncompressed = false): void => {
    files[path] = uncompressed ? [data, { level: 0 }] : data
    manifestEntries.push({
      path,
      size: data.byteLength,
      sha256: sha256Hex(data)
    })
  }

  // mimetype must be first and uncompressed
  files['mimetype'] = [encoder.encode(RGM_MIMETYPE), { level: 0 }]

  // Serialize each cel's actions & binary points
  for (const cel of Object.values(project.cels)) {
    const celActions: DrawingAction[] = []
    const celPoints: StrokePoint[] = []

    for (const actionId of cel.actionIds) {
      const action = project.actions[actionId]
      if (!action) continue
      const pts = project.strokePoints[actionId] ?? []
      const pointOffset = celPoints.length
      celPoints.push(...pts)
      celActions.push({
        ...action,
        pointOffset,
        pointCount: pts.length
      })
    }

    const celJsonBytes = encoder.encode(
      JSON.stringify({ celId: cel.id, actions: celActions }, null, 2)
    )
    addEntry(`cels/${cel.id}.json`, celJsonBytes)

    const celBinBytes = encodePointsBin(celPoints)
    addEntry(`cels/${cel.id}.bin`, celBinBytes)
  }

  for (const [actionId, pathData] of Object.entries(project.paths)) {
    addEntry(`paths/${actionId}.json`, encoder.encode(JSON.stringify(pathData, null, 2)))
  }

  for (const [actionId, textData] of Object.entries(project.texts)) {
    addEntry(`texts/${actionId}.json`, encoder.encode(JSON.stringify(textData, null, 2)))
  }

  if (Object.keys(project.regionFills).length > 0) {
    addEntry(
      'regionFills.json',
      encoder.encode(JSON.stringify(project.regionFills, null, 2))
    )
  }

  for (const rig of Object.values(project.rigs)) {
    addEntry(`rigs/${rig.id}.json`, encoder.encode(JSON.stringify(rig, null, 2)))
    const rigWeights = project.weights[rig.id] ?? []
    addEntry(`rigs/${rig.id}.bin`, encoder.encode(JSON.stringify(rigWeights)))
  }

  const projectJson = {
    ...project,
    actions: undefined,
    strokePoints: undefined,
    paths: undefined,
    texts: undefined,
    regionFills: undefined,
    rigs: undefined,
    weights: undefined
  }
  addEntry('project.json', encoder.encode(JSON.stringify(projectJson, null, 2)))

  const manifest: Manifest = {
    format: 'rangmanch',
    version: RGM_SCHEMA_VERSION,
    appVersion,
    files: manifestEntries
  }
  files['manifest.json'] = encoder.encode(JSON.stringify(manifest, null, 2))

  return zipSync(files, { level: 6 })
}

export type ParseRgmResult =
  | { ok: true; project: Project }
  | { ok: false; error: string }

export function parseRgmArchive(archiveBytes: Uint8Array): ParseRgmResult {
  try {
    let totalBytes = 0
    const entries = unzipSync(archiveBytes, {
      filter: (file) => {
        if (!isSafeArchivePath(file.name)) {
          throw new Error(`Unsafe archive path: ${file.name}`)
        }
        if (file.originalSize > MAX_ENTRY_BYTES) {
          throw new Error(`Archive entry exceeds size limit: ${file.name}`)
        }
        totalBytes += file.originalSize
        if (totalBytes > MAX_TOTAL_BYTES) {
          throw new Error('Archive exceeds maximum uncompressed size limit')
        }
        return true
      }
    })

    const decoder = new TextDecoder()

    const mimetypeBytes = entries['mimetype']
    if (!mimetypeBytes || decoder.decode(mimetypeBytes).trim() !== RGM_MIMETYPE) {
      return { ok: false, error: 'Not a valid .rgm file (missing or invalid mimetype)' }
    }

    const manifestBytes = entries['manifest.json']
    if (!manifestBytes) {
      return { ok: false, error: 'Damaged .rgm file (missing manifest.json)' }
    }

    const parsedManifest = manifestSchema.safeParse(JSON.parse(decoder.decode(manifestBytes)))
    if (!parsedManifest.success) {
      return { ok: false, error: 'Damaged .rgm file (invalid manifest.json)' }
    }

    const manifest = parsedManifest.data
    if (manifest.version > RGM_SCHEMA_VERSION) {
      return {
        ok: false,
        error: `This file was created by a newer version of Rangmanch (schema v${manifest.version})`
      }
    }

    for (const fileMeta of manifest.files) {
      if (!isSafeArchivePath(fileMeta.path)) {
        return { ok: false, error: `Unsafe path in manifest: ${fileMeta.path}` }
      }
      const data = entries[fileMeta.path]
      if (!data) {
        return { ok: false, error: `Damaged .rgm file (missing ${fileMeta.path})` }
      }
      if (data.byteLength !== fileMeta.size || sha256Hex(data) !== fileMeta.sha256) {
        return { ok: false, error: `Damaged .rgm file (checksum mismatch for ${fileMeta.path})` }
      }
    }

    const projectBytes = entries['project.json']
    if (!projectBytes) {
      return { ok: false, error: 'Damaged .rgm file (missing project.json)' }
    }

    const rawProject = JSON.parse(decoder.decode(projectBytes)) as Record<string, unknown>
    const actions: Record<string, DrawingAction> = {}
    const strokePoints: Record<string, StrokePoint[]> = {}
    const paths: Record<string, PathData> = {}
    const texts: Record<string, TextData> = {}
    let regionFills: Record<string, RegionFill> = {}
    const rigs: Record<string, Rig> = {}
    const weights: Record<string, Weight[]> = {}

    const layersRecord = (rawProject['layers'] ?? {}) as Record<string, { rigId?: string | null }>
    for (const layer of Object.values(layersRecord)) {
      if (!layer.rigId) continue
      const rigBytes = entries[`rigs/${layer.rigId}.json`]
      const weightBytes = entries[`rigs/${layer.rigId}.bin`]
      if (rigBytes) {
        const rigParsed = rigSchema.safeParse(JSON.parse(decoder.decode(rigBytes)))
        if (rigParsed.success) {
          rigs[layer.rigId] = rigParsed.data
        }
      }
      if (weightBytes) {
        const weightParsed = z.array(weightSchema).safeParse(JSON.parse(decoder.decode(weightBytes)))
        if (weightParsed.success) {
          weights[layer.rigId] = weightParsed.data
        }
      }
    }

    const celsRecord = (rawProject['cels'] ?? {}) as Record<string, { id: string }>
    for (const celId of Object.keys(celsRecord)) {
      const celJsonBytes = entries[`cels/${celId}.json`]
      const celBinBytes = entries[`cels/${celId}.bin`]
      if (!celJsonBytes || !celBinBytes) {
        return { ok: false, error: `Damaged .rgm file (missing cel data for ${celId})` }
      }
      const celParsed = celActionsFileSchema.safeParse(JSON.parse(decoder.decode(celJsonBytes)))
      if (!celParsed.success) {
        return { ok: false, error: `Damaged .rgm file (invalid cel ${celId})` }
      }
      for (const action of celParsed.data.actions) {
        actions[action.id] = action
        strokePoints[action.id] = decodePointsBin(
          celBinBytes,
          action.pointOffset,
          action.pointCount
        )
        if (action.type === 'path') {
          const pBytes = entries[`paths/${action.id}.json`]
          if (pBytes) {
            const pParsed = pathDataSchema.safeParse(JSON.parse(decoder.decode(pBytes)))
            if (pParsed.success) paths[action.id] = pParsed.data
          }
        } else if (action.type === 'text') {
          const tBytes = entries[`texts/${action.id}.json`]
          if (tBytes) {
            const tParsed = textDataSchema.safeParse(JSON.parse(decoder.decode(tBytes)))
            if (tParsed.success) texts[action.id] = tParsed.data
          }
        }
      }
    }

    if (entries['regionFills.json']) {
      const rfParsed = z
        .record(z.string().uuid(), regionFillSchema)
        .safeParse(JSON.parse(decoder.decode(entries['regionFills.json']!)))
      if (rfParsed.success) {
        regionFills = rfParsed.data
      }
    }

    const fullProject = validateProject({
      ...rawProject,
      actions,
      strokePoints,
      paths,
      texts,
      regionFills,
      rigs: Object.keys(rigs).length > 0 ? rigs : (rawProject['rigs'] ?? {}),
      weights: Object.keys(weights).length > 0 ? weights : (rawProject['weights'] ?? {})
    })

    if (!fullProject.ok) {
      return { ok: false, error: `Invalid project data: ${fullProject.errors.join('; ')}` }
    }

    return { ok: true, project: fullProject.data }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to open .rgm file'
    }
  }
}
