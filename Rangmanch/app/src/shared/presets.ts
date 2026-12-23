export interface SizePreset {
  id: string
  label: string
  width: number
  height: number
}

export const SIZE_PRESETS: readonly SizePreset[] = [
  { id: '1:1', label: '1:1', width: 2048, height: 2048 },
  { id: '9:16', label: '9:16', width: 1080, height: 1920 },
  { id: '16:9', label: '16:9', width: 1920, height: 1080 },
  { id: '4:5', label: '4:5', width: 1080, height: 1350 },
  { id: '4:3', label: '4:3', width: 2048, height: 1536 },
  { id: 'A4', label: 'A4', width: 2480, height: 3508 }
] as const

export const FPS_PRESETS: readonly number[] = [8, 12, 15, 24, 25, 30, 60] as const

export const BACKGROUND_PRESETS: ReadonlyArray<{ id: string; label: string; value: string | null }> = [
  { id: 'white', label: 'White', value: '#FFFFFF' },
  { id: 'paper', label: 'Paper', value: '#F6F5F3' },
  { id: 'dark', label: 'Dark', value: '#17171A' },
  { id: 'transparent', label: 'Transparent', value: null }
] as const
