import { DEFAULT_ENVIRONMENT } from './demo'
import { createTerrain } from './terrain'
import type { ContainerKind, DioramaDesign } from './types'

/** Recipiente vacío, sin sustrato. El relieve es suave y aflora al añadir la primera capa. */
export const createEmptyDesign = (container: ContainerKind, seed: number): DioramaDesign => ({
  container, substrate: [], terrain: createTerrain(container, seed, 0.06), elements: [], environment: { ...DEFAULT_ENVIRONMENT }, seed,
})
