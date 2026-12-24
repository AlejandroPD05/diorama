import type { ContainerKind } from './types'

export interface ContainerSpec {
  kind: ContainerKind
  name: string
  description: string
  /** Altura interior útil (dm). */
  height: number
  footprint: { shape: 'circle'; radius: number } | { shape: 'rect'; halfX: number; halfZ: number }
}

/** Esfera truncada por la base: R es el radio de la esfera y `sink` lo que se corta por debajo. */
const SPHERE_R = 1.75
const SPHERE_SINK = 0.35
/** Cúpula: tramo cilíndrico recto y casquete elipsoidal. */
const DOME_R = 1.45
const DOME_STRAIGHT = 1.55
const DOME_CAP = 1.35

export const CONTAINERS: Record<ContainerKind, ContainerSpec> = {
  dome: {
    kind: 'dome', name: 'Cúpula', description: 'Campana alta sobre base de madera. Favorece el porte vertical.',
    height: DOME_STRAIGHT + DOME_CAP, footprint: { shape: 'circle', radius: DOME_R },
  },
  sphere: {
    kind: 'sphere', name: 'Esfera', description: 'Volumen amplio en el centro y borde bajo.',
    height: SPHERE_R * 2 - SPHERE_SINK * 2, footprint: { shape: 'circle', radius: SPHERE_R },
  },
  cylinder: {
    kind: 'cylinder', name: 'Cilindro', description: 'Paredes rectas y tapa de corcho.',
    height: 3.1, footprint: { shape: 'circle', radius: 1.3 },
  },
  box: {
    kind: 'box', name: 'Rectangular', description: 'Urna apaisada con aristas a la vista.',
    height: 2.1, footprint: { shape: 'rect', halfX: 2.1, halfZ: 1.2 },
  },
}

/** Radio interior a la altura y (dm). En el recipiente rectangular devuelve el semieje menor. */
export function interiorRadiusAt(kind: ContainerKind, y: number): number {
  switch (kind) {
    case 'cylinder':
      return 1.3
    case 'box':
      return 1.2
    case 'dome': {
      if (y <= DOME_STRAIGHT) return DOME_R
      const t = Math.min(1, (y - DOME_STRAIGHT) / DOME_CAP)
      return DOME_R * Math.sqrt(1 - t * t)
    }
    case 'sphere': {
      const d = y + SPHERE_SINK - SPHERE_R
      return Math.sqrt(Math.max(0, SPHERE_R * SPHERE_R - d * d))
    }
  }
}

/** ¿Está el punto (x, z) dentro del recipiente a la altura y, dejando `margin` libre hasta el cristal? */
export function isInside(kind: ContainerKind, x: number, y: number, z: number, margin = 0): boolean {
  const spec = CONTAINERS[kind]
  if (y < 0 || y > spec.height) return false
  if (spec.footprint.shape === 'rect') {
    return Math.abs(x) <= spec.footprint.halfX - margin && Math.abs(z) <= spec.footprint.halfZ - margin
  }
  return Math.hypot(x, z) <= interiorRadiusAt(kind, y) - margin
}

/** Semilado del cuadrado que envuelve la planta del recipiente. */
export function footprintHalfExtent(kind: ContainerKind): number {
  const f = CONTAINERS[kind].footprint
  return f.shape === 'circle' ? f.radius : Math.max(f.halfX, f.halfZ)
}

/** Volumen de aire interior aproximado (litros = dm³) por encima de la cota `fromY`. */
export function airVolume(kind: ContainerKind, fromY: number): number {
  const spec = CONTAINERS[kind]
  const steps = 48
  const dy = (spec.height - fromY) / steps
  if (dy <= 0) return 0
  let v = 0
  for (let i = 0; i < steps; i++) {
    const y = fromY + (i + 0.5) * dy
    const area = spec.footprint.shape === 'rect'
      ? 4 * spec.footprint.halfX * spec.footprint.halfZ
      : Math.PI * interiorRadiusAt(kind, y) ** 2
    v += area * dy
  }
  return v
}
