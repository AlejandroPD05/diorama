import { Vector3 } from 'three'
import { clamp01, lerp } from '@/core/math'
import type { PlantElement } from '@/domain/types'
import { bendAt, type BendPoint } from '../core/bend'
import { chance, type Habitat } from '../core/emit'
import type { InstanceSink } from '../core/pool'
import type { Vigor, VisualState } from '../core/visual'
import type { MossMatWriter } from './mossMat'

export interface PlantHabitat extends Habitat {
  /** Terreno más piedra y madera: por donde trepan musgo y rastrera. */
  surface: (x: number, z: number) => number
  /** ¿Cubre el agua este punto? */
  wet: (x: number, z: number) => boolean
}

export interface PlantContext {
  el: PlantElement
  h: PlantHabitat
  origin: Vector3
  v: VisualState
  vigor: Vigor
  /** Envolvente actual (dm). */
  height: number
  radius: number
  leaves: InstanceSink
  stems: InstanceSink
  mat: MossMatWriter
  /** Lleva una dirección local de la planta al mundo (rotación del elemento). */
  toWorld: (v: Vector3) => Vector3
}

export type PlantBuilder = (c: PlantContext) => void

export const UP = new Vector3(0, 1, 0)
export const GOLDEN = Math.PI * (3 - Math.sqrt(5))

export interface LeafTone {
  yellow: number
  brown: number
  fallen: boolean
}

/** Síntomas de una hoja concreta: empiezan por las viejas y no todas van a la vez. `age` 0 = joven, 1 = vieja. */
export function leafTone(c: PlantContext, i: number, age: number, out: LeafTone): LeafTone {
  const { yellow, brown, loss } = c.vigor
  const r = chance(c.el.seed, i, 901)
  out.yellow = yellow <= 0 ? 0 : clamp01(yellow * 1.45 - (1 - age) * 0.55 - r * 0.6 + c.v.dead)
  out.brown = Math.max(brown <= 0 ? 0 : clamp01(brown * 1.6 - (1 - age) * 0.45 - r * 0.35), c.v.dead * lerp(0.6, 1, Math.max(r, c.vigor.collapse)))
  out.fallen = chance(c.el.seed, i, 902) * lerp(1.25, 0.8, age) < loss
  return out
}

/**
 * Reparto de la longitud del tallo entre los nudos ya emitidos: los nuevos se alargan desde cero, así el
 * tallo crece por la punta sin saltos y ocupa toda la altura disponible con pocos nudos.
 */
export function internodes(size: number, stemBirth: number, spacing: number, count: number, out: number[]): number[] {
  let total = 0
  for (let j = 0; j < count; j++) {
    const w = clamp01((size - stemBirth - j * spacing) / (spacing * 2.5))
    out[j] = w
    total += w
  }
  for (let j = 0; j < count; j++) out[j] = total > 0 ? out[j]! / total : 0
  return out
}

const point: BendPoint = { z: 0, y: 0, angle: 0 }

/** Longitud máxima de un eje con esa elevación y arco que cabe en la envolvente radio×altura. */
export function envelopeLength(elevation: number, arch: number, radius: number, height: number): number {
  let maxX = 0.02
  let maxY = 0.02
  const c = Math.cos(elevation), s = Math.sin(elevation)
  for (let k = 1; k <= 4; k++) {
    bendAt(arch, 0, k / 4, point)
    maxX = Math.max(maxX, point.z * c - point.y * s)
    maxY = Math.max(maxY, point.z * s + point.y * c)
  }
  return Math.min(radius / maxX, height / maxY)
}
