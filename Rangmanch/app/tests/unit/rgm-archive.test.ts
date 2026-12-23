import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { parseRgmArchive, RGM_MIMETYPE, serializeRgmArchive } from '../../src/main/rgm/archive'
import {
  LocalProjectStorage,
  readRgmFile,
  writeRgmFileAtomic
} from '../../src/main/rgm/storage'
import { CommandProcessor, createEmptyProject } from '../../src/shared/commands'

describe('.rgm archive format', () => {
  it('round-trips a project with vector strokes identically', () => {
    const processor = new CommandProcessor(createEmptyProject({ name: 'RoundTrip', fps: 12 }))
    const celId = Object.keys(processor.getProject().cels)[0]!

    processor.execute({
      type: 'stroke.add',
      payload: {
        celId,
        brushId: 'pen-gel',
        color: '#B4233C',
        size: 14,
        opacity: 0.75,
        points: [
          { x: 10.5, y: 20.25, pressure: 0.4, tiltX: 3, tiltY: -1, time: 0 },
          { x: 80.5, y: 120.75, pressure: 0.9, tiltX: 6, tiltY: 2, time: 18 }
        ]
      }
    })

    const original = processor.getProject()
    const bytes = serializeRgmArchive(original)
    const parsed = parseRgmArchive(bytes)

    expect(parsed.ok).toBe(true)
    if (parsed.ok) {
      expect(parsed.project.name).toBe('RoundTrip')
      expect(parsed.project.fps).toBe(12)
      expect(parsed.project.cels[celId]?.actionIds).toEqual(original.cels[celId]?.actionIds)
      const aid = original.cels[celId]!.actionIds[0]!
      expect(parsed.project.actions[aid]?.color).toBe('#B4233C')
      expect(parsed.project.strokePoints[aid]).toHaveLength(2)
      expect(parsed.project.strokePoints[aid]![0]!.x).toBeCloseTo(10.5, 4)
      expect(parsed.project.strokePoints[aid]![1]!.pressure).toBeCloseTo(0.9, 4)
    }
  })

  it('rejects newer schema versions and zip-slip paths', () => {
    const encoder = new TextEncoder()
    const newer = zipSync({
      mimetype: [encoder.encode(RGM_MIMETYPE), { level: 0 }],
      'manifest.json': encoder.encode(
        JSON.stringify({ format: 'rangmanch', version: 99, appVersion: '9.0.0', files: [] })
      )
    })
    const res = parseRgmArchive(newer)
    expect(res.ok).toBe(false)
    if (!res.ok) {
      expect(res.error).toContain('newer version')
    }

    const zipSlip = zipSync({
      '../evil.txt': encoder.encode('bad')
    })
    const slipRes = parseRgmArchive(zipSlip)
    expect(slipRes.ok).toBe(false)
  })

  it('saves atomically, tracks recent files, and recovers from an autosave after a crash', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'rangmanch-test-'))
    try {
      const storage = new LocalProjectStorage(tempDir)
      const project = createEmptyProject({ name: 'CrashRecovery' })
      const filePath = join(tempDir, 'CrashRecovery.rgm')

      const saveRes = writeRgmFileAtomic(filePath, project)
      expect(saveRes.ok).toBe(true)

      const recent = storage.recordRecent(filePath, project)
      expect(recent).toHaveLength(1)
      expect(recent[0]?.missing).toBe(false)

      const readRes = readRgmFile(filePath)
      expect(readRes.ok).toBe(true)

      // Simulate unsaved edit + crash (autosave written, not cleared)
      const processor = new CommandProcessor(project)
      processor.execute({
        type: 'layer.rename',
        payload: { layerId: project.layerOrder[0]!, name: 'Recovered Layer' }
      })
      const edited = processor.getProject()
      const autoRes = storage.writeAutosave(edited, filePath, project.updatedAt)
      expect(autoRes.ok).toBe(true)

      const autosaves = storage.listAutosaves()
      expect(autosaves).toHaveLength(1)
      expect(autosaves[0]?.projectId).toBe(project.id)

      const restored = storage.restoreAutosave(project.id)
      expect(restored.ok).toBe(true)
      if (restored.ok) {
        expect(restored.project.layers[project.layerOrder[0]!]?.name).toBe('Recovered Layer')
        expect(restored.filePath).toBe(filePath)
      }

      storage.clearAutosave(project.id)
      expect(storage.listAutosaves()).toHaveLength(0)

      // Missing recent file is flagged
      rmSync(filePath)
      const recentAfterDelete = storage.getRecent()
      expect(recentAfterDelete[0]?.missing).toBe(true)
    } finally {
      rmSync(tempDir, { recursive: true, force: true })
    }
  })
})
