import { SPECIES } from './species'
import { isPlant, type DioramaElement, type PlantElement } from './types'

export interface ElementExtent {
  /** Radio en planta (dm). */
  radius: number
  /** Altura sobre el terreno (dm). */
  height: number
}

/** Tamaño ecológico de una planta recién colocada (0–1). */
export const YOUNG_PLANT_SIZE = 0.4

export interface PlantGrowth {
  size: number
  spread: number
}

/** Envolvente actual de una planta. Sin estado ecológico, la de una recién colocada. */
export function plantBounds(element: PlantElement, state?: PlantGrowth | null): ElementExtent {
  const spec = SPECIES[element.variant]
  const size = Math.max(0.05, state?.size ?? YOUNG_PLANT_SIZE)
  return {
    radius: spec.maxRadius * element.scale * size + (state?.spread ?? 0),
    height: spec.maxHeight * element.scale * size,
  }
}

const HARD: Record<string, ElementExtent> = {
  boulder: { radius: 0.46, height: 0.42 }, slab: { radius: 0.56, height: 0.2 }, pebbles: { radius: 0.46, height: 0.1 },
  trunk: { radius: 0.8, height: 0.34 }, branch: { radius: 0.72, height: 0.42 }, roots: { radius: 0.7, height: 0.52 }, pond: { radius: 1, height: 0.02 },
}

/** Envolvente visual de cualquier elemento, para marcadores del editor. */
export function elementBounds(element: DioramaElement, state?: PlantGrowth | null): ElementExtent {
  if (isPlant(element)) return plantBounds(element, state)
  const b = HARD[element.variant]!
  return { radius: b.radius * element.scale, height: b.height * element.scale }
}

/** Cápsula en planta: segmento de semilargo `half` sobre el eje X local, engrosado por `radius`. */
interface Core {
  half: number
  radius: number
}

/**
 * Parte maciza de cada elemento, la que no admite otro objeto encima. Las copas sí se entrecruzan: de su
 * competencia se ocupa el motor ecológico, no el editor.
 */
const CORES: Record<DioramaElement['variant'], Core> = {
  moss: { half: 0, radius: 0.1 }, creeper: { half: 0, radius: 0.07 }, fern: { half: 0, radius: 0.08 },
  fittonia: { half: 0, radius: 0.09 }, broadleaf: { half: 0, radius: 0.09 }, climber: { half: 0, radius: 0.07 },
  ivy: { half: 0, radius: 0.07 }, oxalis: { half: 0, radius: 0.07 }, hartstongue: { half: 0, radius: 0.08 }, sedge: { half: 0, radius: 0.08 },
  cactus: { half: 0, radius: 0.16 }, cereus: { half: 0, radius: 0.14 }, echeveria: { half: 0, radius: 0.14 }, haworthia: { half: 0, radius: 0.1 },
  boulder: { half: 0, radius: 0.32 }, slab: { half: 0.14, radius: 0.28 }, pebbles: { half: 0, radius: 0.16 },
  trunk: { half: 0.55, radius: 0.13 }, branch: { half: 0.4, radius: 0.06 }, roots: { half: 0, radius: 0.2 },
  pond: { half: 0, radius: 0.8 },
}

export const coreOf = (e: DioramaElement): Core => {
  const c = CORES[e.variant]
  return { half: c.half * e.scale, radius: c.radius * e.scale }
}
