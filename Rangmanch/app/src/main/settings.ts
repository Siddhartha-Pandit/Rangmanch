import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import { dirname, join } from 'path'
import { z } from 'zod'

export const shortcutsSchema = z.object({
  brush: z.string().min(1).default('b'),
  eraser: z.string().min(1).default('e'),
  fill: z.string().min(1).default('g'),
  selection: z.string().min(1).default('l'),
  fitView: z.string().min(1).default('0'),
  play: z.string().min(1).default(' ')
})

export const appSettingsSchema = z.object({
  theme: z.enum(['system', 'light', 'dark']).default('system'),
  aiEnabled: z.boolean().default(false),
  brushSize: z.number().min(1).max(1000).default(16),
  brushOpacity: z.number().min(1).max(100).default(100),
  eraserSize: z.number().min(1).max(1000).default(28),
  eraserOpacity: z.number().min(1).max(100).default(100),
  shortcuts: shortcutsSchema.default({}),
  customShortcuts: z.record(z.string(), z.string()).default({})
})

export type AppSettings = z.infer<typeof appSettingsSchema>

export const DEFAULT_SETTINGS: AppSettings = appSettingsSchema.parse({})

export class LocalSettingsStore {
  private readonly settingsPath: string

  constructor(dataDir: string) {
    this.settingsPath = join(dataDir, 'settings.json')
  }

  load(): AppSettings {
    if (!existsSync(this.settingsPath)) {
      return DEFAULT_SETTINGS
    }
    try {
      const raw = JSON.parse(readFileSync(this.settingsPath, 'utf-8'))
      const parsed = appSettingsSchema.safeParse(raw)
      return parsed.success ? parsed.data : DEFAULT_SETTINGS
    } catch {
      return DEFAULT_SETTINGS
    }
  }

  save(partial: Partial<AppSettings>): AppSettings {
    const merged = appSettingsSchema.parse({
      ...this.load(),
      ...partial,
      shortcuts: {
        ...this.load().shortcuts,
        ...(partial.shortcuts ?? {})
      }
    })
    mkdirSync(dirname(this.settingsPath), { recursive: true })
    writeFileSync(this.settingsPath, JSON.stringify(merged, null, 2), 'utf-8')
    return merged
  }
}
