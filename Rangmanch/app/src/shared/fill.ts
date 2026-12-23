export interface FloodFillOptions {
  width: number
  height: number
  rgba: Uint8ClampedArray
  startX: number
  startY: number
  tolerance: number
  gapSize: number
}

export interface FloodFillResult {
  mask: Uint8Array
  pixelCount: number
  hitBoundary: boolean
}

function colorDistance(
  rgba: Uint8ClampedArray,
  idx: number,
  tr: number,
  tg: number,
  tb: number,
  ta: number
): number {
  const dr = Math.abs((rgba[idx] ?? 0) - tr)
  const dg = Math.abs((rgba[idx + 1] ?? 0) - tg)
  const db = Math.abs((rgba[idx + 2] ?? 0) - tb)
  const da = Math.abs((rgba[idx + 3] ?? 0) - ta)
  return Math.max(dr, dg, db, da)
}

/**
 * Flood-fills an RGBA buffer starting at (startX, startY) while closing
 * small stroke gaps up to `gapSize` pixels.
 */
export function computeFloodFill(opts: FloodFillOptions): FloodFillResult {
  const { width, height, rgba, tolerance, gapSize } = opts
  const sx = Math.floor(opts.startX)
  const sy = Math.floor(opts.startY)
  const total = width * height
  const mask = new Uint8Array(total)

  if (sx < 0 || sx >= width || sy < 0 || sy >= height) {
    return { mask, pixelCount: 0, hitBoundary: false }
  }

  const startIdx = (sy * width + sx) * 4
  const tr = rgba[startIdx] ?? 0
  const tg = rgba[startIdx + 1] ?? 0
  const tb = rgba[startIdx + 2] ?? 0
  const ta = rgba[startIdx + 3] ?? 0

  // Build barrier mask; when gapSize > 0, dilate barriers by half gapSize
  // so small gaps between strokes are bridged.
  const barrier = new Uint8Array(total)
  for (let i = 0; i < total; i++) {
    if (colorDistance(rgba, i * 4, tr, tg, tb, ta) > tolerance) {
      barrier[i] = 1
    }
  }

  const dilateRadius = Math.max(0, Math.floor(gapSize / 2))
  let effectiveBarrier = barrier
  if (dilateRadius > 0) {
    effectiveBarrier = new Uint8Array(barrier)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (barrier[y * width + x] !== 1) continue
        const minY = Math.max(0, y - dilateRadius)
        const maxY = Math.min(height - 1, y + dilateRadius)
        const minX = Math.max(0, x - dilateRadius)
        const maxX = Math.min(width - 1, x + dilateRadius)
        for (let ny = minY; ny <= maxY; ny++) {
          for (let nx = minX; nx <= maxX; nx++) {
            effectiveBarrier[ny * width + nx] = 1
          }
        }
      }
    }
  }

  if (effectiveBarrier[sy * width + sx] === 1) {
    return { mask, pixelCount: 0, hitBoundary: false }
  }

  const stack = new Int32Array(total)
  let sp = 0
  stack[sp++] = sy * width + sx
  mask[sy * width + sx] = 1

  let pixelCount = 0
  let hitBoundary = false

  while (sp > 0) {
    const pos = stack[--sp]!
    const x = pos % width
    const y = (pos - x) / width
    pixelCount++

    if (x === 0 || x === width - 1 || y === 0 || y === height - 1) {
      hitBoundary = true
    }

    if (x > 0) {
      const n = pos - 1
      if (mask[n] === 0 && effectiveBarrier[n] === 0) {
        mask[n] = 1
        stack[sp++] = n
      }
    }
    if (x < width - 1) {
      const n = pos + 1
      if (mask[n] === 0 && effectiveBarrier[n] === 0) {
        mask[n] = 1
        stack[sp++] = n
      }
    }
    if (y > 0) {
      const n = pos - width
      if (mask[n] === 0 && effectiveBarrier[n] === 0) {
        mask[n] = 1
        stack[sp++] = n
      }
    }
    if (y < height - 1) {
      const n = pos + width
      if (mask[n] === 0 && effectiveBarrier[n] === 0) {
        mask[n] = 1
        stack[sp++] = n
      }
    }
  }

  return { mask, pixelCount, hitBoundary }
}
