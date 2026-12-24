import { Vector3 } from 'three'
import { CONTAINERS, footprintHalfExtent } from '@/domain/containers'
import type { ContainerKind } from '@/domain/types'

export const FOV = 30

interface Room {
  /** Proporción entre el ancho libre y el alto del lienzo. */
  aspect: number
  /** Alto del lienzo por cada unidad de alto libre. */
  margin: number
  /** Lo que sube la imagen, en mitades del alto del lienzo. */
  lift: number
}

/** Punto de mira y distancia con los que el recipiente cabe entero, con su base y su pomo. */
export function frame(kind: ContainerKind, { aspect, margin, lift }: Room): { target: Vector3; distance: number } {
  const { height } = CONTAINERS[kind]
  const radius = footprintHalfExtent(kind)
  const half = Math.max(((height + 1.05) / 2) * margin, (radius * 1.22) / aspect)
  return { target: new Vector3(0, (height + 0.25) / 2 - half * lift, 0), distance: half / Math.tan((FOV * Math.PI) / 360) + radius * 0.35 }
}
