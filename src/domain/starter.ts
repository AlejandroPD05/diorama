import { BIOMES, type BiomeId } from './biomes'
import { createTerrain } from './terrain'
import type { ContainerKind, DioramaDesign } from './types'

/** Recipiente vacío, sin sustrato y con el ambiente del bioma. El relieve es suave y aflora al añadir la primera capa. */
export const createEmptyDesign = (container: ContainerKind, seed: number, biome: BiomeId = 'tropical'): DioramaDesign => ({
  biome, container, substrate: [], terrain: createTerrain(container, seed, 0.06), elements: [], environment: { ...BIOMES[biome].environment }, seed,
})
