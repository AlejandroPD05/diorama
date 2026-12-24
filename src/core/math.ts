import { hash32 } from './rng'

export const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v)
export const clamp01 = (v: number) => clamp(v, 0, 1)
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smoothstep = (edge0: number, edge1: number, x: number) => {
  const t = clamp01((x - edge0) / (edge1 - edge0))
  return t * t * (3 - 2 * t)
}

/** Ruido de valor 2D suavizado, en [-1, 1]. */
export function valueNoise2(x: number, y: number, seed: number): number {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const u = smoothstep(0, 1, x - xi)
  const v = smoothstep(0, 1, y - yi)
  const at = (i: number, j: number) => hash32(seed, xi + i, yi + j) / 2147483648 - 1
  return lerp(lerp(at(0, 0), at(1, 0), u), lerp(at(0, 1), at(1, 1), u), v)
}

export function fbm2(x: number, y: number, seed: number, octaves = 4): number {
  let sum = 0
  let amp = 0.5
  let norm = 0
  let f = 1
  for (let o = 0; o < octaves; o++) {
    sum += amp * valueNoise2(x * f, y * f, seed + o * 1013)
    norm += amp
    amp *= 0.5
    f *= 2.03
  }
  return sum / norm
}
