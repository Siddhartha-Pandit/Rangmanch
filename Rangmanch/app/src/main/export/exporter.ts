import { spawn, type ChildProcess } from 'child_process'
import { mkdtempSync, renameSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { dirname, join } from 'path'
import { evaluateCameraAtFrame, evaluateLayerAtFrame } from '../../shared/keyframes'
import { pathToSvgD } from '../../shared/paths'
import type { Project } from '../../shared/schema'

export type ExportFormat = 'mp4' | 'gif' | 'png-sequence' | 'png' | 'svg'

export interface ExportRequest {
  project: Project
  format: ExportFormat
  outputPath: string
  width: number
  height: number
  startFrame: number
  endFrame: number
  framePngDataUrls: string[]
  ffmpegPath?: string
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/**
 * Exports a single frame of a Rangmanch project as a standalone SVG document.
 * Vector strokes are emitted as SVG polylines/paths; textured/wet brushwork
 * can be embedded as a fallback PNG <image> when provided.
 */
export function buildProjectSvg(
  project: Project,
  frame: number,
  embeddedRasterDataUrl?: string
): string {
  const parts: string[] = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${project.width}" height="${project.height}" viewBox="0 0 ${project.width} ${project.height}">`,
    `<title>${escapeXml(project.name)}</title>`
  ]

  if (project.background) {
    parts.push(`<rect width="100%" height="100%" fill="${project.background}" />`)
  }

  if (embeddedRasterDataUrl) {
    parts.push(
      `<image href="${embeddedRasterDataUrl}" width="${project.width}" height="${project.height}" />`
    )
  }

  const cam = evaluateCameraAtFrame(project, frame)
  const hasCamTransform = cam.x !== 0 || cam.y !== 0 || cam.zoom !== 1 || cam.rotation !== 0
  if (hasCamTransform) {
    const cx = project.width / 2
    const cy = project.height / 2
    parts.push(
      `<g transform="translate(${cx - cam.x},${cy - cam.y}) scale(${cam.zoom}) rotate(${cam.rotation}) translate(${-cx},${-cy})">`
    )
  }

  for (const layerId of project.layerOrder) {
    const layer = project.layers[layerId]
    if (!layer || !layer.visible || layer.type !== 'drawing') continue
    if (frame < layer.startFrame || frame >= layer.startFrame + layer.duration) continue

    const cel = Object.values(project.cels).find(
      (c) =>
        c.layerId === layerId &&
        frame >= c.startFrame &&
        frame < c.startFrame + c.holdFrames
    )
    if (!cel) continue

    const lt = evaluateLayerAtFrame(project, layerId, frame)
    const lx = lt?.x ?? layer.transform.x
    const ly = lt?.y ?? layer.transform.y
    const lsx = lt?.scaleX ?? layer.transform.scaleX
    const lsy = lt?.scaleY ?? layer.transform.scaleY
    const lrot = lt?.rotation ?? layer.transform.rotation
    const lop = lt?.opacity ?? layer.opacity

    parts.push(
      `<g id="${escapeXml(layer.id)}" opacity="${lop}" transform="translate(${lx},${ly}) scale(${lsx},${lsy}) rotate(${lrot})">`
    )
    for (const actionId of cel.actionIds) {
      const action = project.actions[actionId]
      const pathData = project.paths?.[actionId]
      if (action?.type === 'path' && pathData) {
        const d = pathToSvgD(pathData)
        if (d) {
          const fillAttr = pathData.fill ?? 'none'
          const strokeAttr = pathData.stroke ? pathData.stroke.color : 'none'
          const strokeW = pathData.stroke ? pathData.stroke.size : 0
          const opacityAttr = pathData.stroke ? pathData.stroke.opacity : 1
          parts.push(
            `<path d="${d}" fill="${fillAttr}" fill-rule="evenodd" stroke="${strokeAttr}" stroke-width="${strokeW}" opacity="${opacityAttr}" stroke-linecap="round" stroke-linejoin="round" />`
          )
        }
        continue
      }
      const textData = project.texts?.[actionId]
      if (action?.type === 'text' && textData) {
        const anchor = textData.align === 'center' ? 'middle' : textData.align === 'right' ? 'end' : 'start'
        parts.push(
          `<text x="${textData.x.toFixed(2)}" y="${textData.y.toFixed(2)}" fill="${textData.color}" font-size="${textData.size}" font-family="${escapeXml(textData.fontId)}" letter-spacing="${textData.spacing}" text-anchor="${anchor}">${escapeXml(textData.content)}</text>`
        )
        continue
      }
      const points = project.strokePoints[actionId]
      if (!action || !points || points.length === 0 || action.type !== 'stroke') continue

      if (points.length === 1) {
        const p = points[0]!
        parts.push(
          `<circle cx="${p.x.toFixed(2)}" cy="${p.y.toFixed(2)}" r="${(action.size / 2).toFixed(2)}" fill="${action.color}" fill-opacity="${action.opacity}" />`
        )
      } else {
        const d = points
          .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(2)},${p.y.toFixed(2)}`)
          .join(' ')
        parts.push(
          `<path d="${d}" fill="none" stroke="${action.color}" stroke-width="${action.size}" stroke-opacity="${action.opacity}" stroke-linecap="round" stroke-linejoin="round" />`
        )
      }
    }
    parts.push('</g>')
  }

  if (hasCamTransform) {
    parts.push('</g>')
  }

  parts.push('</svg>')
  return parts.join('\n')
}

export function decodePngDataUrl(dataUrl: string): Uint8Array {
  const prefix = 'data:image/png;base64,'
  const base64 = dataUrl.startsWith(prefix) ? dataUrl.slice(prefix.length) : dataUrl
  return new Uint8Array(Buffer.from(base64, 'base64'))
}

export class ProjectExporter {
  private activeChild: ChildProcess | null = null
  private cancelled = false

  cancel(): void {
    this.cancelled = true
    if (this.activeChild) {
      try {
        this.activeChild.kill('SIGTERM')
      } catch {
        // ignore
      }
      this.activeChild = null
    }
  }

  async export(
    req: ExportRequest,
    onProgress?: (percent: number) => void
  ): Promise<{ ok: true; outputPath: string } | { ok: false; error: string; canceled?: boolean }> {
    this.cancelled = false
    const tempDir = mkdtempSync(join(tmpdir(), 'rangmanch-export-'))
    const tempOut = join(tempDir, 'output')

    try {
      if (req.format === 'svg') {
        const svg = buildProjectSvg(req.project, req.startFrame, req.framePngDataUrls[0])
        writeFileSync(tempOut, svg, 'utf-8')
        if (this.cancelled) {
          return { ok: false, canceled: true, error: 'Export cancelled' }
        }
        onProgress?.(100)
        renameSync(tempOut, req.outputPath)
        return { ok: true, outputPath: req.outputPath }
      }

      if (req.format === 'png') {
        const pngBytes = decodePngDataUrl(req.framePngDataUrls[0] ?? '')
        writeFileSync(tempOut, pngBytes)
        if (this.cancelled) {
          return { ok: false, canceled: true, error: 'Export cancelled' }
        }
        onProgress?.(100)
        renameSync(tempOut, req.outputPath)
        return { ok: true, outputPath: req.outputPath }
      }

      if (req.format === 'png-sequence') {
        const total = Math.max(1, req.framePngDataUrls.length)
        const baseDir = dirname(req.outputPath)
        for (let i = 0; i < req.framePngDataUrls.length; i++) {
          if (this.cancelled) {
            return { ok: false, canceled: true, error: 'Export cancelled' }
          }
          const frameNum = String(req.startFrame + i).padStart(4, '0')
          const framePath = join(baseDir, `${req.project.name}_frame_${frameNum}.png`)
          writeFileSync(framePath, decodePngDataUrl(req.framePngDataUrls[i]!))
          onProgress?.(Math.round(((i + 1) / total) * 100))
        }
        return { ok: true, outputPath: baseDir }
      }

      // Write frame PNGs into tempDir for FFmpeg MP4 or GIF
      for (let i = 0; i < req.framePngDataUrls.length; i++) {
        if (this.cancelled) {
          return { ok: false, canceled: true, error: 'Export cancelled' }
        }
        const frameFile = join(tempDir, `frame_${String(i + 1).padStart(5, '0')}.png`)
        writeFileSync(frameFile, decodePngDataUrl(req.framePngDataUrls[i]!))
        onProgress?.(Math.round(((i + 1) / Math.max(1, req.framePngDataUrls.length)) * 50))
      }

      const ffmpegBin = req.ffmpegPath ?? 'ffmpeg'
      const inputPattern = join(tempDir, 'frame_%05d.png')
      const args =
        req.format === 'gif'
          ? [
              '-y',
              '-framerate',
              String(req.project.fps),
              '-i',
              inputPattern,
              '-vf',
              `scale=${req.width}:${req.height}:flags=lanczos`,
              tempOut + '.gif'
            ]
          : [
              '-y',
              '-framerate',
              String(req.project.fps),
              '-i',
              inputPattern,
              '-vf',
              `scale=${req.width}:${req.height}`,
              '-c:v',
              'libx264',
              '-pix_fmt',
              'yuv420p',
              tempOut + '.mp4'
            ]

      const targetTemp = req.format === 'gif' ? `${tempOut}.gif` : `${tempOut}.mp4`

      await new Promise<void>((resolve, reject) => {
        const child = spawn(ffmpegBin, args)
        this.activeChild = child
        child.on('error', (err) => reject(err))
        child.on('exit', (code) => {
          this.activeChild = null
          if (this.cancelled) {
            reject(new Error('Export cancelled'))
          } else if (code === 0) {
            resolve()
          } else {
            reject(new Error(`FFmpeg exited with code ${code ?? 'unknown'}`))
          }
        })
      })

      onProgress?.(100)
      renameSync(targetTemp, req.outputPath)
      return { ok: true, outputPath: req.outputPath }
    } catch (err) {
      if (this.cancelled) {
        return { ok: false, canceled: true, error: 'Export cancelled' }
      }
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Export failed'
      }
    } finally {
      try {
        rmSync(tempDir, { recursive: true, force: true })
      } catch {
        // ignore cleanup error
      }
    }
  }
}
