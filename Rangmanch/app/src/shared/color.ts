export interface RgbColor {
  r: number // 0-255
  g: number // 0-255
  b: number // 0-255
}

export interface HsbColor {
  h: number // 0-360
  s: number // 0-100
  b: number // 0-100
}

export interface HslColor {
  h: number // 0-360
  s: number // 0-100
  l: number // 0-100
}

export function normalizeHex(input: string): string | null {
  const trimmed = input.trim()
  const match = /^#?([0-9a-fA-F]{6})$/.exec(trimmed)
  if (!match) {
    return null
  }
  return `#${match[1]!.toUpperCase()}`
}

export function hexToRgb(hex: string): RgbColor | null {
  const normalized = normalizeHex(hex)
  if (!normalized) {
    return null
  }
  return {
    r: parseInt(normalized.slice(1, 3), 16),
    g: parseInt(normalized.slice(3, 5), 16),
    b: parseInt(normalized.slice(5, 7), 16)
  }
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  const toHex = (n: number): string =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0')
      .toUpperCase()
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`
}

export function rgbToHsb({ r, g, b }: RgbColor): HsbColor {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const delta = max - min

  let h = 0
  if (delta > 0) {
    if (max === rn) {
      h = 60 * (((gn - bn) / delta) % 6)
    } else if (max === gn) {
      h = 60 * ((bn - rn) / delta + 2)
    } else {
      h = 60 * ((rn - gn) / delta + 4)
    }
  }
  if (h < 0) {
    h += 360
  }

  const s = max === 0 ? 0 : (delta / max) * 100
  const v = max * 100

  return {
    h: Math.round(h),
    s: Math.round(s),
    b: Math.round(v)
  }
}

export function hsbToRgb({ h, s, b }: HsbColor): RgbColor {
  const hn = ((h % 360) + 360) % 360
  const sn = Math.max(0, Math.min(100, s)) / 100
  const vn = Math.max(0, Math.min(100, b)) / 100

  const c = vn * sn
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1))
  const m = vn - c

  let r1 = 0
  let g1 = 0
  let b1 = 0
  if (hn < 60) {
    r1 = c
    g1 = x
  } else if (hn < 120) {
    r1 = x
    g1 = c
  } else if (hn < 180) {
    g1 = c
    b1 = x
  } else if (hn < 240) {
    g1 = x
    b1 = c
  } else if (hn < 300) {
    r1 = x
    b1 = c
  } else {
    r1 = c
    b1 = x
  }

  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255)
  }
}

export function rgbToHsl({ r, g, b }: RgbColor): HslColor {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const delta = max - min

  let h = 0
  if (delta > 0) {
    if (max === rn) {
      h = 60 * (((gn - bn) / delta) % 6)
    } else if (max === gn) {
      h = 60 * ((bn - rn) / delta + 2)
    } else {
      h = 60 * ((rn - gn) / delta + 4)
    }
  }
  if (h < 0) {
    h += 360
  }

  const l = (max + min) / 2
  const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1))

  return {
    h: Math.round(h),
    s: Math.round(s * 100),
    l: Math.round(l * 100)
  }
}

export function hslToRgb({ h, s, l }: HslColor): RgbColor {
  const hn = ((h % 360) + 360) % 360
  const sn = Math.max(0, Math.min(100, s)) / 100
  const ln = Math.max(0, Math.min(100, l)) / 100

  const c = (1 - Math.abs(2 * ln - 1)) * sn
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1))
  const m = ln - c / 2

  let r1 = 0
  let g1 = 0
  let b1 = 0
  if (hn < 60) {
    r1 = c
    g1 = x
  } else if (hn < 120) {
    r1 = x
    g1 = c
  } else if (hn < 180) {
    g1 = c
    b1 = x
  } else if (hn < 240) {
    g1 = x
    b1 = c
  } else if (hn < 300) {
    r1 = x
    b1 = c
  } else {
    r1 = c
    b1 = x
  }

  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255)
  }
}
