import { clamp } from '@/core/math'
import { substrateThickness, surfaceHeight } from '@/domain/terrain'
import type { DioramaDesign } from '@/domain/types'

/** Muestreador del terreno. Suma las capas una sola vez: se consulta decenas de miles de veces por edición. */
export function groundSampler(design: Pick<DioramaDesign, 'substrate' | 'terrain'>): (x: number, z: number) => number {
  const flat = { substrate: [{ material: 'soil' as const, thickness: substrateThickness(design.substrate) }], terrain: design.terrain }
  return (x, z) => surfaceHeight(flat, x, z)
}

/** ¿Cubre alguna lámina de agua este punto? */
export function wetSampler(design: DioramaDesign): (x: number, z: number) => boolean {
  const ponds = design.elements.filter((e) => e.category === 'water')
  if (!ponds.length) return () => false
  const ground = groundSampler(design)
  const levels = ponds.map((p) => ground(p.x, p.z) + p.yOffset)
  return (x, z) => ponds.some((p, i) => Math.hypot(x - p.x, z - p.z) < p.scale * 0.94 && ground(x, z) < levels[i]! + 0.03)
}

/** Resumen barato del relieve y las capas: detecta cualquier pincelada sin comparar arrays. */
export function terrainStamp(design: DioramaDesign): string {
  let h = 0
  for (const v of design.terrain.heights) h = (Math.imul(h, 31) + Math.round(v * 1e5)) | 0
  return `${design.container}|${design.terrain.halfExtent}|${substrateThickness(design.substrate).toFixed(5)}|${h}`
}

const CELLS = 128

/**
 * Mapa de alturas de piedra y madera visto desde arriba. Permite que musgo y rastrera trepen por ellas
 * sin lanzar rayos: se rasterizan los vértices ya transformados.
 */
export class ReliefMap {
  private readonly heights = new Float32Array(CELLS * CELLS).fill(-1)
  private readonly half: number

  constructor(half: number) {
    this.half = half
  }

  splat(x: number, y: number, z: number): void {
    const i = Math.floor(((x + this.half) / (2 * this.half)) * CELLS)
    const j = Math.floor(((z + this.half) / (2 * this.half)) * CELLS)
    if (i < 0 || j < 0 || i >= CELLS || j >= CELLS) return
    const o = j * CELLS + i
    if (y > this.heights[o]!) this.heights[o] = y
  }

  /** Altura interpolada; -1 donde no hay nada. */
  at(x: number, z: number, ground: number): number {
    const u = clamp(((x + this.half) / (2 * this.half)) * CELLS - 0.5, 0, CELLS - 1.001)
    const v = clamp(((z + this.half) / (2 * this.half)) * CELLS - 0.5, 0, CELLS - 1.001)
    const i = Math.floor(u), j = Math.floor(v)
    const fu = u - i, fv = v - j
    const h = (a: number, b: number) => Math.max(ground, this.heights[(j + b) * CELLS + i + a]!)
    return (h(0, 0) * (1 - fu) + h(1, 0) * fu) * (1 - fv) + (h(0, 1) * (1 - fu) + h(1, 1) * fu) * fv
  }
}
