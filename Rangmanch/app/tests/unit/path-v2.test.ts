import { createHash, randomUUID } from 'crypto'
import { zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { parseRgmArchive, RGM_MIMETYPE, serializeRgmArchive } from '../../src/main/rgm/archive'
import { CommandProcessor, createEmptyProject } from '../../src/shared/commands'

describe('Path model and .rgm file version 2', () => {
  it('saves and reopens paths & texts in .rgm v2 and supports undo', () => {
    const processor = new CommandProcessor(createEmptyProject({ name: 'VectorV2' }))
    const celId = Object.keys(processor.getProject().cels)[0]!
    const pathId = randomUUID()
    const textId = randomUUID()

    expect(
      processor.execute({
        type: 'path.add',
        payload: {
          actionId: pathId,
          celId,
          path: {
            subpaths: [
              {
                closed: true,
                nodes: [
                  { id: randomUUID(), x: 100, y: 100, inX: 0, inY: 0, outX: 30, outY: 0, kind: 'smooth' },
                  { id: randomUUID(), x: 200, y: 150, inX: 0, inY: -20, outX: 0, outY: 20, kind: 'smooth' },
                  { id: randomUUID(), x: 100, y: 200, inX: 20, inY: 0, outX: -20, outY: 0, kind: 'corner' }
                ]
              }
            ],
            stroke: {
              brushId: 'pen-gel',
              color: '#B4233C',
              size: 8,
              opacity: 1,
              seed: 1,
              ends: 'round'
            },
            fill: '#F0647A',
            widthProfile: [{ t: 0, factor: 1 }, { t: 1, factor: 0.5 }]
          }
        }
      }).ok
    ).toBe(true)

    expect(
      processor.execute({
        type: 'text.add',
        payload: {
          actionId: textId,
          celId,
          text: {
            content: 'रङ्गमञ्च',
            fontId: 'Mukta',
            size: 48,
            x: 150,
            y: 300,
            spacing: 0,
            align: 'center',
            color: '#1E1E22'
          }
        }
      }).ok
    ).toBe(true)

    const bytes = serializeRgmArchive(processor.getProject())
    const reopened = parseRgmArchive(bytes)
    expect(reopened.ok).toBe(true)
    if (reopened.ok) {
      expect(reopened.project.paths[pathId]?.subpaths[0]?.nodes).toHaveLength(3)
      expect(reopened.project.paths[pathId]?.fill).toBe('#F0647A')
      expect(reopened.project.texts[textId]?.content).toBe('रङ्गमञ्च')
    }

    // Undo removes text, then path
    expect(processor.undo().ok).toBe(true)
    expect(processor.getProject().texts[textId]).toBeUndefined()
    expect(processor.undo().ok).toBe(true)
    expect(processor.getProject().paths[pathId]).toBeUndefined()
  })

  it('upgrades a v1 .rgm file unchanged', () => {
    const base = createEmptyProject({ name: 'LegacyV1' })
    const celId = Object.keys(base.cels)[0]!
    const encoder = new TextEncoder()
    const celJson = encoder.encode(JSON.stringify({ celId, actions: [] }))
    const celBin = new Uint8Array(0)
    const projJson = encoder.encode(JSON.stringify({ ...base, paths: undefined, texts: undefined, regionFills: undefined }))
    const sha = (d: Uint8Array): string => createHash('sha256').update(d).digest('hex')

    const manifest = encoder.encode(
      JSON.stringify({
        format: 'rangmanch',
        version: 1,
        appVersion: '0.1.0',
        files: [
          { path: `cels/${celId}.json`, size: celJson.byteLength, sha256: sha(celJson) },
          { path: `cels/${celId}.bin`, size: celBin.byteLength, sha256: sha(celBin) },
          { path: 'project.json', size: projJson.byteLength, sha256: sha(projJson) }
        ]
      })
    )

    const v1Bytes = zipSync({
      mimetype: [encoder.encode(RGM_MIMETYPE), { level: 0 }],
      [`cels/${celId}.json`]: celJson,
      [`cels/${celId}.bin`]: celBin,
      'project.json': projJson,
      'manifest.json': manifest
    })

    const parsed = parseRgmArchive(v1Bytes)
    expect(parsed.ok).toBe(true)
    if (parsed.ok) {
      expect(parsed.project.name).toBe('LegacyV1')
      expect(parsed.project.paths).toEqual({})
      expect(parsed.project.texts).toEqual({})
    }
  })
})
