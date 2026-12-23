import { createHash } from 'crypto'
import { readFileSync, statSync } from 'fs'
import { basename, extname } from 'path'
import type { Asset } from '../../shared/schema'
import { sanitizeSvg } from './svgSanitizer'

export const SUPPORTED_IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.svg'])
export const SUPPORTED_VIDEO_EXTS = new Set(['.mp4', '.webm', '.mov'])
export const SUPPORTED_AUDIO_EXTS = new Set(['.mp3', '.wav', '.m4a'])
export const ALL_SUPPORTED_EXTS = [
  'PNG',
  'JPG',
  'WebP',
  'SVG',
  'MP4',
  'WebM',
  'MOV',
  'MP3',
  'WAV',
  'M4A'
]
export const LARGE_MEDIA_WARNING_BYTES = 50 * 1024 * 1024

export type ImportedMediaResult =
  | {
      ok: true
      asset: Asset
      bytes: Uint8Array
      ext: string
      warning?: string
    }
  | { ok: false; error: string }

function hasValidMagicBytes(ext: string, bytes: Uint8Array): boolean {
  if (bytes.byteLength < 4) return false
  if (ext === '.png') {
    return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
  }
  if (ext === '.jpg' || ext === '.jpeg') {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  }
  if (ext === '.webp') {
    return (
      bytes.byteLength >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    )
  }
  if (ext === '.wav') {
    return bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
  }
  return true
}

export function importMediaFromFile(filePath: string): ImportedMediaResult {
  const fileName = basename(filePath)
  const ext = extname(filePath).toLowerCase()

  let kind: Asset['kind'] | null = null
  if (SUPPORTED_IMAGE_EXTS.has(ext)) kind = 'image'
  else if (SUPPORTED_VIDEO_EXTS.has(ext)) kind = 'video'
  else if (SUPPORTED_AUDIO_EXTS.has(ext)) kind = 'audio'

  if (!kind) {
    return {
      ok: false,
      error: `Unsupported file "${fileName}". Supported types: ${ALL_SUPPORTED_EXTS.join(', ')}`
    }
  }

  try {
    const stat = statSync(filePath)
    if (stat.size === 0) {
      return { ok: false, error: `Damaged or empty file "${fileName}"` }
    }
    const warning =
      stat.size > LARGE_MEDIA_WARNING_BYTES
        ? `"${fileName}" is ${Math.round(stat.size / (1024 * 1024))} MB and may slow down saving`
        : undefined

    let bytes: Uint8Array = new Uint8Array(readFileSync(filePath))

    if (ext === '.svg') {
      const sanitized = sanitizeSvg(new TextDecoder().decode(bytes))
      if (!sanitized.ok) {
        return { ok: false, error: `Damaged SVG "${fileName}": ${sanitized.error}` }
      }
      bytes = new TextEncoder().encode(sanitized.svg)
    } else if (!hasValidMagicBytes(ext, bytes)) {
      return { ok: false, error: `Damaged or unreadable ${ext.toUpperCase()} file "${fileName}"` }
    }

    const id = createHash('sha256').update(bytes).digest('hex')
    const asset: Asset = {
      id,
      kind,
      originalName: fileName
    }

    return { ok: true, asset, bytes, ext, warning }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : `Failed to read "${fileName}"`
    }
  }
}
