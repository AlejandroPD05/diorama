import { clamp, clamp01, smoothstep } from '@/core/math'
import { surfaceHeight } from '@/domain/terrain'
import { POND_DEPTH } from '@/ecology/params'
import type { DioramaDesign, WaterElement } from '@/domain/types'

type Ground = Pick<DioramaDesign, 'substrate' | 'terrain'>

/** Vaso de una zona de agua, deducido del relieve. Cotas en dm. */
export interface PondShape {
  x: number
  z: number
  radius: number
  bottom: number
  /** Cota de la lámina con la charca llena. */
  full: number
}

const FULL_FILM = 0.016

export function pondShape(design: Ground, element: Pick<WaterElement, 'x' | 'z' | 'scale' | 'yOffset'>): PondShape {
  const { x, z } = element
  const radius = Math.max(0.08, element.scale)
  const ring: number[] = []
  let bottom = surfaceHeight(design, x, z)
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2
    const c = Math.cos(a)
    const s = Math.sin(a)
    ring.push(surfaceHeight(design, x + c * radius, z + s * radius))
    for (const k of [0.35, 0.7]) bottom = Math.min(bottom, surfaceHeight(design, x + c * radius * k, z + s * radius * k))
  }
  ring.sort((a, b) => a - b)
  // Rebosadero: el punto bajo del borde, ignorando alguna muesca aislada.
  const spill = ring[4]! - 0.012
  // En terreno llano no hay vaso: queda una película apoyada en el suelo.
  const full = clamp(spill, bottom + 0.02, bottom + 0.4) + element.yOffset
  return { x, z, radius, bottom, full }
}

/** Fracción visual de llenado a partir de los litros y la capacidad. */
export const pondFill = (liters: number, capacity: number) => clamp01(liters / Math.max(1e-6, capacity))

/** Cota de la lámina. Un cuenco es aproximadamente parabólico: el volumen crece con el cuadrado del calado. */
export const pondLevel = (shape: PondShape, fill: number) => shape.bottom + (shape.full - shape.bottom) * Math.sqrt(fill) - (1 - smoothstep(0, 0.02, fill)) * 0.05

/** Película sobre el suelo, solo para charcas sin depresión: con vaso propio basta la lámina horizontal. */
export const pondFilm = (shape: PondShape, fill: number) => FULL_FILM * smoothstep(0, 0.35, fill) * (1 - smoothstep(0.025, 0.06, shape.full - shape.bottom))

/** Capacidad (L), con la misma profundidad media que usa el motor ecológico. */
export const pondCapacity = (element: Pick<WaterElement, 'scale'>) => Math.PI * element.scale * element.scale * POND_DEPTH
