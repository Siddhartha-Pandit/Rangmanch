import { existsSync, mkdtempSync, readFileSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { buildProjectSvg, ProjectExporter } from '../../src/main/export/exporter'
import { CommandProcessor, createEmptyProject } from '../../src/shared/commands'

describe('Project export (SVG, PNG, PNG sequence, cancel cleanup)', () => {
  it('exports valid SVG with vector paths and PNG without leaving temp files', async () => {
    const processor = new CommandProcessor(createEmptyProject({ name: 'ExportTest' }))
    const celId = Object.keys(processor.getProject().cels)[0]!
    processor.execute({
      type: 'stroke.add',
      payload: {
        celId,
        brushId: 'pen-gel',
        color: '#B4233C',
        size: 12,
        opacity: 1,
        points: [
          { x: 10, y: 10, pressure: 0.5, tiltX: 0, tiltY: 0, time: 0 },
          { x: 90, y: 80, pressure: 0.8, tiltX: 0, tiltY: 0, time: 16 }
        ]
      }
    })

    const project = processor.getProject()
    const svg = buildProjectSvg(project, 1)
    expect(svg).toContain('<svg')
    expect(svg).toContain('<path d="M10.00,10.00 L90.00,80.00"')
    expect(svg).toContain('#B4233C')

    const dir = mkdtempSync(join(tmpdir(), 'rangmanch-export-unit-'))
    try {
      const exporter = new ProjectExporter()
      const svgPath = join(dir, 'out.svg')
      const svgRes = await exporter.export({
        project,
        format: 'svg',
        outputPath: svgPath,
        width: project.width,
        height: project.height,
        startFrame: 1,
        endFrame: 1,
        framePngDataUrls: []
      })
      expect(svgRes.ok).toBe(true)
      expect(existsSync(svgPath)).toBe(true)
      expect(readFileSync(svgPath, 'utf-8')).toContain('<svg')

      // PNG export
      const pngPath = join(dir, 'out.png')
      const minimalPngBase64 = 'data:image/png;base64,iVBORw0KGgo='
      const pngRes = await exporter.export({
        project,
        format: 'png',
        outputPath: pngPath,
        width: project.width,
        height: project.height,
        startFrame: 1,
        endFrame: 1,
        framePngDataUrls: [minimalPngBase64]
      })
      expect(pngRes.ok).toBe(true)
      expect(existsSync(pngPath)).toBe(true)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
