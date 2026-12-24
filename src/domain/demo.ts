import { createRng } from '@/core/rng'
import { BIOMES, type BiomeId } from './biomes'
import { createTerrain, sculptTerrain } from './terrain'
import type { DioramaDesign, DioramaElement, EnvironmentSettings, SubstrateLayer, Terrain } from './types'

export const DEFAULT_ENVIRONMENT: EnvironmentSettings = BIOMES.tropical.environment
export const TROPICAL_SUBSTRATE: readonly SubstrateLayer[] = BIOMES.tropical.substrate

type Placed = Pick<DioramaElement, 'category' | 'variant' | 'x' | 'z' | 'scale'> & { ry?: number; yOffset?: number; rx?: number; rz?: number }
interface Scene { terrain: Terrain; placed: Placed[] }

/** Claro con agua delante, ladera boscosa detrás. */
function tropical(seed: number): Scene {
  let terrain = createTerrain('dome', seed, 0.14)
  terrain = sculptTerrain(terrain, -0.35, -0.75, 1.0, 0.42, -0.4, 0.8)
  terrain = sculptTerrain(terrain, 0.85, -0.35, 0.7, 0.2, -0.4, 0.8)
  terrain = sculptTerrain(terrain, 0.42, 0.72, 0.55, -0.26, -0.4, 0.8)
  return { terrain, placed: [
    { category: 'wood', variant: 'trunk', x: -0.42, z: -0.12, scale: 1, ry: 0.5 },
    { category: 'wood', variant: 'roots', x: 0.35, z: -0.55, scale: 0.9, ry: 2.1 },
    { category: 'wood', variant: 'branch', x: 0.72, z: 0.18, scale: 0.7, ry: -0.7 },
    { category: 'rock', variant: 'boulder', x: 0.02, z: 0.42, scale: 0.75, ry: 0.4 },
    { category: 'rock', variant: 'boulder', x: 0.88, z: 0.5, scale: 0.5, ry: 2.2 },
    { category: 'rock', variant: 'slab', x: -0.78, z: 0.55, scale: 0.7, ry: 1.1 },
    { category: 'rock', variant: 'pebbles', x: 0.32, z: 1.02, scale: 0.8, ry: 0 },
    { category: 'water', variant: 'pond', x: 0.42, z: 0.74, scale: 0.34 },
    { category: 'plant', variant: 'climber', x: -0.55, z: -0.72, scale: 1, ry: 0.3 },
    { category: 'plant', variant: 'climber', x: 0.15, z: -0.95, scale: 0.85, ry: 1.9 },
    { category: 'plant', variant: 'fern', x: 0.62, z: -0.62, scale: 1, ry: 0.9 },
    { category: 'plant', variant: 'fern', x: -0.95, z: -0.1, scale: 0.85, ry: 2.7 },
    { category: 'plant', variant: 'fern', x: -0.2, z: -0.66, scale: 0.7, ry: 4.1 },
    { category: 'plant', variant: 'broadleaf', x: 0.95, z: -0.08, scale: 0.85, ry: 0 },
    { category: 'plant', variant: 'broadleaf', x: -0.28, z: 0.72, scale: 0.7, ry: 1.2 },
    { category: 'plant', variant: 'fittonia', x: -0.62, z: 0.28, scale: 1, ry: 0 },
    { category: 'plant', variant: 'fittonia', x: -0.5, z: 0.98, scale: 0.85, ry: 2 },
    { category: 'plant', variant: 'fittonia', x: 0.42, z: 0.1, scale: 0.8, ry: 3 },
    { category: 'plant', variant: 'creeper', x: -0.1, z: 0.02, scale: 0.8, ry: 0.2 },
    { category: 'plant', variant: 'creeper', x: 1.02, z: 0.25, scale: 0.55, ry: 1.4 },
    { category: 'moss', variant: 'moss', x: -0.3, z: 0.38, scale: 1.1 },
    { category: 'moss', variant: 'moss', x: 0.1, z: 0.75, scale: 0.8 },
    { category: 'moss', variant: 'moss', x: 0.75, z: 0.75, scale: 0.8 },
    { category: 'moss', variant: 'moss', x: -0.85, z: 0.8, scale: 0.7 },
    { category: 'moss', variant: 'moss', x: 0.35, z: -0.3, scale: 1.1 },
    { category: 'moss', variant: 'moss', x: -0.75, z: -0.5, scale: 1 },
    { category: 'moss', variant: 'moss', x: 0.9, z: -0.6, scale: 0.8 },
  ] }
}

/** Tronco caído cubierto de musgo entre lenguas de ciervo, con la hiedra subiendo por él. */
function temperate(seed: number): Scene {
  let terrain = createTerrain('sphere', seed, 0.1)
  terrain = sculptTerrain(terrain, -0.5, -0.7, 1.1, 0.34, -0.4, 0.8)
  terrain = sculptTerrain(terrain, 0.75, -0.45, 0.8, 0.2, -0.4, 0.8)
  terrain = sculptTerrain(terrain, 0.1, 0.75, 0.7, -0.14, -0.4, 0.8)
  return { terrain, placed: [
    { category: 'wood', variant: 'trunk', x: 0.1, z: -0.3, scale: 1.15, ry: -0.35 },
    { category: 'wood', variant: 'branch', x: -0.95, z: 0.42, scale: 0.7, ry: 0.9 },
    { category: 'rock', variant: 'boulder', x: 0.98, z: 0.32, scale: 0.8, ry: 1.3 },
    { category: 'rock', variant: 'boulder', x: 0.72, z: 0.66, scale: 0.45, ry: 0.2 },
    { category: 'rock', variant: 'slab', x: -0.42, z: 0.72, scale: 0.75, ry: 2.4 },
    { category: 'rock', variant: 'pebbles', x: 0.28, z: 1.02, scale: 0.7, ry: 0.5 },
    { category: 'plant', variant: 'hartstongue', x: -0.6, z: -0.72, scale: 1, ry: 0.4 },
    { category: 'plant', variant: 'hartstongue', x: 0.55, z: -0.88, scale: 0.9, ry: 2.2 },
    { category: 'plant', variant: 'hartstongue', x: -1.12, z: -0.22, scale: 0.75, ry: 4 },
    { category: 'plant', variant: 'hartstongue', x: 0.42, z: 0.36, scale: 0.6, ry: 1.1 },
    { category: 'plant', variant: 'sedge', x: 1.05, z: -0.35, scale: 0.95, ry: 0 },
    { category: 'plant', variant: 'sedge', x: -0.05, z: -1.12, scale: 0.9, ry: 2 },
    { category: 'plant', variant: 'sedge', x: -0.88, z: 0.92, scale: 0.6, ry: 1 },
    { category: 'plant', variant: 'ivy', x: -0.32, z: -0.05, scale: 0.9, ry: 0.6 },
    { category: 'plant', variant: 'ivy', x: 1.2, z: 0.02, scale: 0.65, ry: 3 },
    { category: 'plant', variant: 'oxalis', x: -0.62, z: 0.3, scale: 1, ry: 0 },
    { category: 'plant', variant: 'oxalis', x: 0.1, z: 0.62, scale: 0.85, ry: 1.6 },
    { category: 'plant', variant: 'oxalis', x: -0.15, z: 1.12, scale: 0.7, ry: 2.8 },
    { category: 'plant', variant: 'oxalis', x: 0.62, z: -0.22, scale: 0.8, ry: 0.7 },
    { category: 'moss', variant: 'moss', x: 0.2, z: -0.05, scale: 1.1 },
    { category: 'moss', variant: 'moss', x: -0.2, z: 0.42, scale: 1 },
    { category: 'moss', variant: 'moss', x: 0.72, z: 0.2, scale: 0.9 },
    { category: 'moss', variant: 'moss', x: 0.5, z: 0.92, scale: 0.8 },
    { category: 'moss', variant: 'moss', x: -0.62, z: 0.98, scale: 0.8 },
    { category: 'moss', variant: 'moss', x: -1.05, z: 0.18, scale: 0.8 },
    { category: 'moss', variant: 'moss', x: -0.2, z: -0.62, scale: 1 },
  ] }
}

/** Duna al fondo con los cactus altos; delante, suculentas al abrigo de las piedras. */
function desert(seed: number): Scene {
  let terrain = createTerrain('box', seed, 0.09)
  terrain = sculptTerrain(terrain, -1.15, -0.6, 1.1, 0.34, -0.4, 0.8)
  terrain = sculptTerrain(terrain, 1.3, -0.75, 0.9, 0.22, -0.4, 0.8)
  terrain = sculptTerrain(terrain, 0.35, 0.55, 0.9, -0.08, -0.4, 0.8)
  return { terrain, placed: [
    { category: 'rock', variant: 'boulder', x: -0.42, z: -0.42, scale: 1.05, ry: 0.7 },
    { category: 'rock', variant: 'boulder', x: 0.12, z: -0.62, scale: 0.65, ry: 2.5 },
    { category: 'rock', variant: 'slab', x: 1.22, z: 0.02, scale: 0.95, ry: 0.4 },
    { category: 'rock', variant: 'boulder', x: 1.68, z: 0.38, scale: 0.55, ry: 1.7 },
    { category: 'rock', variant: 'pebbles', x: 0.55, z: 0.62, scale: 0.9, ry: 0 },
    { category: 'rock', variant: 'pebbles', x: -1.45, z: 0.62, scale: 0.75, ry: 1.9 },
    { category: 'wood', variant: 'branch', x: 0.62, z: 0.12, scale: 0.85, ry: 2.6 },
    { category: 'plant', variant: 'cereus', x: -1.25, z: -0.58, scale: 1, ry: 0.4 },
    { category: 'plant', variant: 'cereus', x: 1.42, z: -0.68, scale: 0.8, ry: 2.1 },
    { category: 'plant', variant: 'cereus', x: 0.62, z: -0.78, scale: 0.55, ry: 1.2 },
    { category: 'plant', variant: 'cactus', x: -0.82, z: 0.12, scale: 1.1, ry: 0 },
    { category: 'plant', variant: 'cactus', x: 0.98, z: -0.38, scale: 0.9, ry: 1.4 },
    { category: 'plant', variant: 'cactus', x: 0.18, z: 0.78, scale: 0.75, ry: 2.8 },
    { category: 'plant', variant: 'cactus', x: -1.72, z: 0.05, scale: 0.8, ry: 0.9 },
    { category: 'plant', variant: 'echeveria', x: -0.12, z: 0.1, scale: 1, ry: 0.5 },
    { category: 'plant', variant: 'echeveria', x: 1.02, z: 0.6, scale: 0.95, ry: 1.8 },
    { category: 'plant', variant: 'echeveria', x: -1.08, z: 0.78, scale: 0.8, ry: 2.6 },
    { category: 'plant', variant: 'echeveria', x: -0.32, z: 0.52, scale: 0.65, ry: 0.1 },
    { category: 'plant', variant: 'haworthia', x: -0.55, z: 0.86, scale: 0.85, ry: 0 },
    { category: 'plant', variant: 'haworthia', x: 1.62, z: -0.08, scale: 0.9, ry: 1 },
    { category: 'plant', variant: 'haworthia', x: 0.42, z: -0.28, scale: 0.75, ry: 2 },
  ] }
}

const SCENES: Record<BiomeId, (seed: number) => Scene> = { tropical, temperate, desert }

/** Ecosistema de demostración de un bioma, ya establecido. */
export function createDemoDesign(biome: BiomeId = 'tropical', seed = 20261): DioramaDesign {
  const { terrain, placed } = SCENES[biome](seed)
  const { substrate, environment, demo } = BIOMES[biome]
  const rng = createRng(seed)
  const elements = placed.map(({ ry = 0, rx = 0, rz = 0, yOffset = 0, ...e }, i) => ({
    ...e, id: `demo-${i + 1}`, yOffset, rotation: [rx, ry, rz], seed: rng.int(1, 1e9),
  })) as DioramaElement[]
  return { biome, container: demo.container, substrate: substrate.map((l) => ({ ...l })), terrain, elements, environment: { ...environment }, seed }
}

/** Tamaño inicial de las plantas de la demo tropical: ecosistema ya establecido, con margen para crecer. */
export const DEMO_PLANT_SIZE = BIOMES.tropical.demo.plantSize
