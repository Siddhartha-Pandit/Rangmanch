import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { importMediaFromFile } from '../../src/main/media/importer'
import { sanitizeSvg } from '../../src/main/media/svgSanitizer'

describe('SVG sanitization', () => {
  it('removes script tags, event handlers, and javascript URLs', () => {
    const dirty = `<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(2)</script><a href="javascript:alert(3)"><rect width="10" height="10" onclick="evil()"/></a></svg>`
    const res = sanitizeSvg(dirty)
    expect(res.ok).toBe(true)
    if (res.ok) {
      expect(res.svg).not.toContain('<script')
      expect(res.svg).not.toContain('onload')
      expect(res.svg).not.toContain('onclick')
      expect(res.svg).not.toContain('javascript:')
      expect(res.svg).toContain('<rect')
    }
  })
})

describe('Media importer', () => {
  it('imports valid PNG and SVG, rejects unsupported or damaged files', () => {
    const dir = mkdtempSync(join(tmpdir(), 'rangmanch-media-'))
    try {
      // Valid minimal PNG header
      const pngPath = join(dir, 'sample.png')
      writeFileSync(pngPath, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
      const pngRes = importMediaFromFile(pngPath)
      expect(pngRes.ok).toBe(true)
      if (pngRes.ok) {
        expect(pngRes.asset.kind).toBe('image')
        expect(pngRes.asset.id).toMatch(/^[0-9a-f]{64}$/)
      }

      // Damaged PNG
      const badPngPath = join(dir, 'corrupt.png')
      writeFileSync(badPngPath, Buffer.from('not-a-png'))
      const badPngRes = importMediaFromFile(badPngPath)
      expect(badPngRes.ok).toBe(false)

      // Unsupported extension
      const txtPath = join(dir, 'notes.txt')
      writeFileSync(txtPath, 'hello')
      const txtRes = importMediaFromFile(txtPath)
      expect(txtRes.ok).toBe(false)
      if (!txtRes.ok) {
        expect(txtRes.error).toContain('Unsupported file')
        expect(txtRes.error).toContain('PNG')
      }
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
