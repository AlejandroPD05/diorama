import { clamp, fbm2, smoothstep } from '@/core/math'
import { footprintHalfExtent } from './containers'
import type { ContainerKind, DioramaDesign, SubstrateLayer, Terrain } from './types'

export const TERRAIN_SIZE = 49

export const substrateThickness = (layers: readonly SubstrateLayer[]) => layers.reduce((s, l) => s + l.thickness, 0)

/** Relieve más bajo permitido: deja siempre una pizca de sustrato sobre la base. */
export const minRelief = (design: Pick<DioramaDesign, 'substrate'>) => 0.06 - substrateThickness(design.substrate)

/** Relieve natural: colinas de baja frecuencia más irregularidad fina. */
export function createTerrain(kind: ContainerKind, seed: number, amplitude = 0.22): Terrain {
  const halfExtent = footprintHalfExtent(kind)
  const size = TERRAIN_SIZE
  const heights = new Array<number>(size * size)
  for (let iz = 0; iz < size; iz++) {
    for (let ix = 0; ix < size; ix++) {
      const x = (ix / (size - 1)) * 2 * halfExtent - halfExtent
      const z = (iz / (size - 1)) * 2 * halfExtent - halfExtent
      const hills = fbm2(x * 0.75 + 5.2, z * 0.75 - 3.1, seed, 3)
      const detail = fbm2(x * 3.1, z * 3.1, seed + 77, 3)
      heights[iz * size + ix] = amplitude * (hills * 1.5 + detail * 0.22)
    }
  }
  return { size, halfExtent, heights }
}

/** Pincel de modelado: suma `strength` dm en el centro con caída suave. Devuelve un terreno nuevo. */
export function sculptTerrain(t: Terrain, x: number, z: number, radius: number, strength: number, min: number, max: number): Terrain {
  const heights = t.heights.slice()
  const step = (2 * t.halfExtent) / (t.size - 1)
  for (let iz = 0; iz < t.size; iz++) {
    for (let ix = 0; ix < t.size; ix++) {
      const d = Math.hypot(ix * step - t.halfExtent - x, iz * step - t.halfExtent - z)
      if (d >= radius) continue
      const i = iz * t.size + ix
      const h = heights[i]!
      // Lo que ya rebasa un límite (por engrosar las capas, por ejemplo) no salta hacia él al rozarlo.
      heights[i] = clamp(h + strength * (1 - smoothstep(0, radius, d)), Math.min(min, h), Math.max(max, h))
    }
  }
  return { ...t, heights }
}

/** Relieve interpolado bilinealmente en (x, z). */
export function reliefAt(t: Terrain, x: number, z: number): number {
  const n = t.size - 1
  const u = clamp(((x + t.halfExtent) / (2 * t.halfExtent)) * n, 0, n)
  const v = clamp(((z + t.halfExtent) / (2 * t.halfExtent)) * n, 0, n)
  const ix = Math.min(n - 1, Math.floor(u))
  const iz = Math.min(n - 1, Math.floor(v))
  const fu = u - ix
  const fv = v - iz
  const at = (i: number, j: number) => t.heights[(iz + j) * t.size + ix + i]!
  return (at(0, 0) * (1 - fu) + at(1, 0) * fu) * (1 - fv) + (at(0, 1) * (1 - fu) + at(1, 1) * fu) * fv
}

/** Cota de la superficie (dm sobre la base). Nunca baja de un mínimo para no perforar la base. */
export function surfaceHeight(design: Pick<DioramaDesign, 'substrate' | 'terrain'>, x: number, z: number): number {
  return Math.max(0.04, substrateThickness(design.substrate) + reliefAt(design.terrain, x, z))
}
