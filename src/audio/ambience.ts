import { clamp01, smoothstep } from '@/core/math'
import type { BiomeId } from '@/domain/biomes'
import { sunElevation } from '@/ecology/daylight'

export interface Surroundings {
  minutes: number
  photoperiod: number
  /** Apertura de la tapa (0–1). */
  ventilation: number
  biome: BiomeId
  /** °C del aire interior. */
  temperature: number
  /** Agua en el cristal (0–1). */
  condensation: number
  /** Litros en las charcas. */
  pondWater: number
  isopods: number
}

/** Qué se oye. Los niveles van de 0 a 1; las frecuencias son sucesos por minuto. */
export interface Ambience {
  air: number
  babble: number
  crickets: number
  chirps: number
  drips: number
  birds: number
  rustles: number
}

const BIRDS: Record<BiomeId, number> = { tropical: 7, temperate: 9, desert: 1.5 }
const INSECTS: Record<BiomeId, number> = { tropical: 1, temperate: 0.8, desert: 0.6 }

/** El sonido sale del estado del terrario: nada suena si en el modelo no hay motivo. */
export function ambienceOf(s: Surroundings): Ambience {
  const sun = sunElevation(s.minutes, s.photoperiod)
  const night = smoothstep(0.05, -0.2, sun)
  const day = smoothstep(-0.05, 0.2, sun)
  // Se canta más con el sol bajo que a mediodía.
  const chorus = day * (1.6 - smoothstep(0.2, 0.8, sun))
  // Ley de Dolbear: los grillos cantan más deprisa cuanto más calor hace, y con frío callan.
  const chirps = Math.max(0, 7 * s.temperature - 30)
  return {
    air: 0.25 + 0.75 * clamp01(s.ventilation),
    babble: clamp01(s.pondWater / 0.4),
    crickets: chirps > 0 ? night * INSECTS[s.biome] : 0,
    chirps: Math.min(chirps, 240),
    drips: 26 * smoothstep(0.25, 1, s.condensation),
    birds: BIRDS[s.biome] * chorus,
    rustles: Math.min(14, s.isopods / 3) * (0.25 + 0.75 * night),
  }
}
