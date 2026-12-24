import type { FaunaId } from './fauna'
import type { ContainerKind, EnvironmentSettings, PlantSpeciesId, SubstrateLayer } from './types'

export const BIOME_IDS = ['tropical', 'temperate', 'desert'] as const
export type BiomeId = (typeof BIOME_IDS)[number]

/** Punto de partida de un ecosistema. Después nada obliga a respetarlo: solo decide cómo empieza. */
export interface Biome {
  id: BiomeId
  name: string
  description: string
  /** Mezcla recomendada, de abajo arriba. */
  substrate: readonly SubstrateLayer[]
  environment: EnvironmentSettings
  /** Humedad con la que llega el sustrato (1 = todo lo que retiene). */
  saturation: number
  /** Las piedras y la madera llegan con musgo y verdín. */
  mossy: boolean
  /** Especies que viven a gusto en estas condiciones. */
  species: readonly PlantSpeciesId[]
  /** Ecosistema de demostración: nombre, recipiente, tamaño de las plantas y fauna. */
  demo: { name: string; container: ContainerKind; plantSize: number; fauna: Partial<Record<FaunaId, number>> }
}

export const BIOMES: Record<BiomeId, Biome> = {
  tropical: {
    id: 'tropical', name: 'Tropical', description: 'Cálido, húmedo y casi cerrado. El agua se recicla sola durante semanas.',
    substrate: [{ material: 'gravel', thickness: 0.2 }, { material: 'sand', thickness: 0.08 }, { material: 'organic', thickness: 0.12 }, { material: 'soil', thickness: 0.28 }],
    environment: { roomTemperature: 22, temperatureSwing: 3, lightIntensity: 0.9, photoperiod: 12, ventilation: 0.03, heldHumidity: null },
    saturation: 0.62, mossy: true, species: ['fern', 'fittonia', 'creeper', 'broadleaf', 'climber', 'moss'],
    demo: { name: 'Bosque tropical', container: 'dome', plantSize: 0.62, fauna: { springtails: 60, isopods: 12 } },
  },
  temperate: {
    id: 'temperate', name: 'Templado', description: 'Fresco y a media luz, como el suelo de un hayedo. Todo crece más despacio.',
    substrate: [{ material: 'gravel', thickness: 0.2 }, { material: 'soil', thickness: 0.22 }, { material: 'organic', thickness: 0.2 }],
    environment: { roomTemperature: 14, temperatureSwing: 4, lightIntensity: 0.75, photoperiod: 11, ventilation: 0.04, heldHumidity: null },
    saturation: 0.66, mossy: true, species: ['ivy', 'oxalis', 'hartstongue', 'sedge', 'moss'],
    demo: { name: 'Bosque templado', container: 'sphere', plantSize: 0.66, fauna: { springtails: 80, isopods: 10 } },
  },
  desert: {
    id: 'desert', name: 'Árido', description: 'Mucha luz, aire seco y la tapa abierta. Se riega poco y de tarde en tarde.',
    substrate: [{ material: 'gravel', thickness: 0.24 }, { material: 'soil', thickness: 0.2 }, { material: 'sand', thickness: 0.18 }],
    environment: { roomTemperature: 24, temperatureSwing: 6, lightIntensity: 1.35, photoperiod: 13, ventilation: 1, heldHumidity: null },
    saturation: 0.4, mossy: false, species: ['cactus', 'cereus', 'echeveria', 'haworthia'],
    demo: { name: 'Desierto', container: 'box', plantSize: 0.7, fauna: {} },
  },
}

/** Los diseños anteriores a los biomas eran todos tropicales. */
export const biomeOf = (design: { biome?: BiomeId }): Biome => BIOMES[design.biome ?? 'tropical']
