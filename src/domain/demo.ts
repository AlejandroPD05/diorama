import { createRng } from '@/core/rng'
import { createTerrain, sculptTerrain } from './terrain'
import type { DioramaDesign, DioramaElement, EnvironmentSettings, SubstrateLayer } from './types'

export const DEFAULT_ENVIRONMENT: EnvironmentSettings = {
  roomTemperature: 22, temperatureSwing: 3, lightIntensity: 0.9, photoperiod: 12, ventilation: 0.03, heldHumidity: null,
}

export const TROPICAL_SUBSTRATE: SubstrateLayer[] = [
  { material: 'gravel', thickness: 0.2 },
  { material: 'sand', thickness: 0.08 },
  { material: 'organic', thickness: 0.12 },
  { material: 'soil', thickness: 0.28 },
]

type Placed = Omit<DioramaElement, 'id' | 'seed' | 'yOffset' | 'rotation'> & { ry?: number; yOffset?: number; rx?: number; rz?: number }

/** Bosque tropical de demostración en cúpula: claro con agua delante, ladera boscosa detrás. */
export function createDemoDesign(seed = 20261): DioramaDesign {
  let terrain = createTerrain('dome', seed, 0.14)
  terrain = sculptTerrain(terrain, -0.35, -0.75, 1.0, 0.42, -0.4, 0.8)
  terrain = sculptTerrain(terrain, 0.85, -0.35, 0.7, 0.2, -0.4, 0.8)
  terrain = sculptTerrain(terrain, 0.42, 0.72, 0.55, -0.26, -0.4, 0.8)
  const placed: Placed[] = [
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
  ] as Placed[]
  const rng = createRng(seed)
  const elements = placed.map(({ ry = 0, rx = 0, rz = 0, yOffset = 0, ...e }, i) => ({
    ...e, id: `demo-${i + 1}`, yOffset, rotation: [rx, ry, rz], seed: rng.int(1, 1e9),
  })) as DioramaElement[]
  return { container: 'dome', substrate: TROPICAL_SUBSTRATE.map((l) => ({ ...l })), terrain, elements, environment: { ...DEFAULT_ENVIRONMENT }, seed }
}

/** Tamaño inicial de las plantas de la demo: ecosistema ya establecido, con margen para crecer. */
export const DEMO_PLANT_SIZE = 0.62
