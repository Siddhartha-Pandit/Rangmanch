import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync
} from 'fs'
import { basename, join } from 'path'
import { z } from 'zod'
import type { Project } from '../../shared/schema'
import { parseRgmArchive, serializeRgmArchive } from './archive'

export interface RecentFileEntry {
  path: string
  name: string
  width: number
  height: number
  lastOpened: string
  missing?: boolean
}

const recentFileEntrySchema = z.object({
  path: z.string().min(1),
  name: z.string().min(1),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  lastOpened: z.string().min(1)
})

export interface AutosaveMeta {
  projectId: string
  projectName: string
  filePath: string | null
  savedAt: string | null
  autosavedAt: string
}

const autosaveMetaSchema = z.object({
  projectId: z.string().uuid(),
  projectName: z.string().min(1),
  filePath: z.string().nullable(),
  savedAt: z.string().nullable(),
  autosavedAt: z.string().min(1)
})

export function writeRgmFileAtomic(
  filePath: string,
  project: Project,
  appVersion = '0.1.0'
): { ok: true } | { ok: false; error: string } {
  const tempPath = `${filePath}.tmp-${Date.now()}`
  try {
    const bytes = serializeRgmArchive(project, appVersion)
    writeFileSync(tempPath, bytes)
    const verifyBytes = readFileSync(tempPath)
    const verified = parseRgmArchive(new Uint8Array(verifyBytes))
    if (!verified.ok) {
      rmSync(tempPath, { force: true })
      return { ok: false, error: `Save verification failed: ${verified.error}` }
    }
    renameSync(tempPath, filePath)
    return { ok: true }
  } catch (err) {
    try {
      rmSync(tempPath, { force: true })
    } catch {
      // ignore cleanup error
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to save .rgm file'
    }
  }
}

export function readRgmFile(
  filePath: string
): { ok: true; project: Project } | { ok: false; error: string } {
  try {
    if (!existsSync(filePath)) {
      return { ok: false, error: `File not found: ${basename(filePath)}` }
    }
    const bytes = readFileSync(filePath)
    return parseRgmArchive(new Uint8Array(bytes))
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to read .rgm file'
    }
  }
}

export class LocalProjectStorage {
  private readonly dataDir: string
  private readonly recentPath: string
  private readonly autosaveDir: string

  constructor(dataDir: string) {
    this.dataDir = dataDir
    this.recentPath = join(dataDir, 'recent.json')
    this.autosaveDir = join(dataDir, 'autosave')
    mkdirSync(this.dataDir, { recursive: true })
    mkdirSync(this.autosaveDir, { recursive: true })
  }

  getRecent(): RecentFileEntry[] {
    if (!existsSync(this.recentPath)) {
      return []
    }
    try {
      const raw = JSON.parse(readFileSync(this.recentPath, 'utf-8'))
      const parsed = z.array(recentFileEntrySchema).safeParse(raw)
      if (!parsed.success) {
        return []
      }
      return parsed.data.map((entry) => ({
        ...entry,
        missing: !existsSync(entry.path)
      }))
    } catch {
      return []
    }
  }

  recordRecent(filePath: string, project: Project): RecentFileEntry[] {
    const current = this.getRecent().filter((item) => item.path !== filePath)
    const next: RecentFileEntry[] = [
      {
        path: filePath,
        name: project.name,
        width: project.width,
        height: project.height,
        lastOpened: new Date().toISOString()
      },
      ...current
    ].slice(0, 20)
    writeFileSync(this.recentPath, JSON.stringify(next, null, 2), 'utf-8')
    return this.getRecent()
  }

  removeRecent(filePath: string): RecentFileEntry[] {
    const next = this.getRecent().filter((item) => item.path !== filePath)
    writeFileSync(
      this.recentPath,
      JSON.stringify(
        next.map(({ missing: _missing, ...rest }) => rest),
        null,
        2
      ),
      'utf-8'
    )
    return this.getRecent()
  }

  writeAutosave(
    project: Project,
    filePath: string | null,
    savedAt: string | null
  ): { ok: true } | { ok: false; error: string } {
    const rgmPath = join(this.autosaveDir, `${project.id}.rgm`)
    const metaPath = join(this.autosaveDir, `${project.id}.meta.json`)
    const res = writeRgmFileAtomic(rgmPath, project)
    if (!res.ok) {
      return res
    }
    const meta: AutosaveMeta = {
      projectId: project.id,
      projectName: project.name,
      filePath,
      savedAt,
      autosavedAt: new Date().toISOString()
    }
    writeFileSync(metaPath, JSON.stringify(meta, null, 2), 'utf-8')
    return { ok: true }
  }

  listAutosaves(): AutosaveMeta[] {
    if (!existsSync(this.autosaveDir)) {
      return []
    }
    const files = readdirSync(this.autosaveDir)
    const metas: AutosaveMeta[] = []
    for (const file of files) {
      if (!file.endsWith('.meta.json')) continue
      try {
        const parsed = autosaveMetaSchema.safeParse(
          JSON.parse(readFileSync(join(this.autosaveDir, file), 'utf-8'))
        )
        if (!parsed.success) continue
        const rgmPath = join(this.autosaveDir, `${parsed.data.projectId}.rgm`)
        if (existsSync(rgmPath)) {
          metas.push(parsed.data)
        }
      } catch {
        // ignore corrupt meta
      }
    }
    return metas
  }

  restoreAutosave(
    projectId: string
  ): { ok: true; project: Project; filePath: string | null } | { ok: false; error: string } {
    const rgmPath = join(this.autosaveDir, `${projectId}.rgm`)
    const metaPath = join(this.autosaveDir, `${projectId}.meta.json`)
    const readRes = readRgmFile(rgmPath)
    if (!readRes.ok) {
      return readRes
    }
    let filePath: string | null = null
    if (existsSync(metaPath)) {
      try {
        const meta = autosaveMetaSchema.safeParse(JSON.parse(readFileSync(metaPath, 'utf-8')))
        if (meta.success) {
          filePath = meta.data.filePath
        }
      } catch {
        // ignore
      }
    }
    return { ok: true, project: readRes.project, filePath }
  }

  clearAutosave(projectId: string): void {
    rmSync(join(this.autosaveDir, `${projectId}.rgm`), { force: true })
    rmSync(join(this.autosaveDir, `${projectId}.meta.json`), { force: true })
  }
}
