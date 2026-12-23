export type ThemeMode = 'light' | 'dark'

export interface ColorPalette {
  primary: string
  secondary: string
  background: string
  panelSurface: string
  canvasSurround: string
  border: string
  text: string
  mutedText: string
  error: string
  success: string
  textOnPrimary: string
}

export const THEME_PALETTES: Record<ThemeMode, ColorPalette> = {
  light: {
    primary: '#B4233C',
    secondary: '#1F4E9A',
    background: '#F6F5F3',
    panelSurface: '#FFFFFF',
    canvasSurround: '#E4E2DE',
    border: '#DAD7D2',
    text: '#1E1E22',
    mutedText: '#5F5F68',
    error: '#B3261E',
    success: '#1E7A46',
    textOnPrimary: '#FFFFFF'
  },
  dark: {
    primary: '#F0647A',
    secondary: '#7FA8EE',
    background: '#17171A',
    panelSurface: '#222227',
    canvasSurround: '#101012',
    border: '#3A3A42',
    text: '#F2F1EF',
    mutedText: '#ABA9B2',
    error: '#FF8A80',
    success: '#6FD39A',
    textOnPrimary: '#17171A'
  }
}

export const THEME_METRICS = {
  gridUnitPx: 8,
  radiusPx: 8,
  borderWidthPx: 1,
  focusRingWidthPx: 2,
  iconSizePx: 20,
  buttonHeightPx: 36,
  toolButtonSizePx: 40,
  inputHeightPx: 32,
  modalWidthPx: 480,
  topBarHeightPx: 48,
  toolRailWidthPx: 56,
  rightColumnWidthPx: 280,
  timelineHeightPx: 220,
  minWindowWidthPx: 1280,
  minWindowHeightPx: 720,
  typography: {
    headingFamily: "'Mukta', sans-serif",
    bodyFamily: "'Inter', 'Mukta', sans-serif",
    screenTitlePx: 24,
    dialogTitlePx: 18,
    panelTitlePx: 14,
    dialogBodyPx: 14,
    panelBodyPx: 13,
    minLabelPx: 12
  }
} as const
