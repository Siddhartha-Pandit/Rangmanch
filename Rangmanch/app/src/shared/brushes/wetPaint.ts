export interface RgbaSample {
  r: number
  g: number
  b: number
  a: number
}

/**
 * Deterministic wet-paint / smudge color mixing helper.
 * Mixes a brush's carried paint with the underlying canvas sample.
 */
export function mixWetPaint(
  carried: RgbaSample,
  underlying: RgbaSample,
  mixing: number,
  wetness: number
): RgbaSample {
  const m = Math.max(0, Math.min(1, mixing))
  const w = Math.max(0, Math.min(1, wetness))
  const pickup = m * w
  if (underlying.a <= 0.001) {
    return carried
  }
  return {
    r: carried.r * (1 - pickup) + underlying.r * pickup,
    g: carried.g * (1 - pickup) + underlying.g * pickup,
    b: carried.b * (1 - pickup) + underlying.b * pickup,
    a: Math.max(carried.a, underlying.a * pickup)
  }
}
