import { brushSchema, type Brush } from '../schema'

const presetModules = import.meta.glob('./presets/*.json', { eager: true }) as Record<
  string,
  { default?: unknown } | unknown
>

export function loadBrushesFromModules(
  modules: Record<string, { default?: unknown } | unknown>
): Brush[] {
  const brushes: Brush[] = []
  for (const mod of Object.values(modules)) {
    const raw = (mod && typeof mod === 'object' && 'default' in mod ? mod.default : mod) as unknown
    const parsed = brushSchema.safeParse(raw)
    if (parsed.success) {
      brushes.push(parsed.data)
    }
  }
  return brushes.sort((a, b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name))
}

export const BUILTIN_BRUSHES: Brush[] = loadBrushesFromModules(presetModules)

export const DEFAULT_BRUSH: Brush = BUILTIN_BRUSHES.find((b) => b.id === 'pen-gel') ?? {
  id: 'pen-gel',
  name: 'Gel Pen',
  group: 'Pens',
  tip: 'round',
  spacing: 0.15,
  jitter: 0,
  scatter: 0,
  grain: 0,
  wetness: 0,
  mixing: 0,
  pressureCurve: [0.4, 0.75, 1]
}

export function getBrushById(brushId: string | undefined): Brush {
  if (!brushId) return DEFAULT_BRUSH
  return BUILTIN_BRUSHES.find((b) => b.id === brushId) ?? DEFAULT_BRUSH
}

export function getBrushGroups(brushes: Brush[] = BUILTIN_BRUSHES): string[] {
  return Array.from(new Set(brushes.map((b) => b.group)))
}
