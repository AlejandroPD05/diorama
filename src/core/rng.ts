/** Generadores deterministas. Ningún módulo del dominio puede usar Math.random. */

/** Mezcla enteros en un hash uint32 (avalancha tipo murmur3). */
export function hash32(...values: number[]): number {
  let h = 0x9e3779b9
  for (const v of values) {
    h ^= v | 0
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b)
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
    h ^= h >>> 16
  }
  return h >>> 0
}

export function hashString(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return h >>> 0
}

export interface Rng {
  /** Uniforme en [0, 1). */
  next(): number
  range(min: number, max: number): number
  /** Entero en [min, max]. */
  int(min: number, max: number): number
  pick<T>(items: readonly T[]): T
  /** Estado interno serializable; permite reanudar la secuencia. */
  state(): number
}

/** mulberry32: 32 bits de estado, suficiente para variación visual y sucesos ecológicos. */
export function createRng(seed: number): Rng {
  let s = seed >>> 0
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return {
    next,
    range: (min, max) => min + (max - min) * next(),
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    pick: (items) => items[Math.floor(next() * items.length)]!,
    state: () => s,
  }
}
