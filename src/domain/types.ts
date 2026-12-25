/**
 * Contrato de datos de DIORAMA. Lo comparten ecología, gráficos, interfaz y persistencia.
 *
 * Unidades espaciales: 1 unidad = 1 decímetro (10 cm). Eje Y hacia arriba; y = 0 es la base
 * interior del recipiente. Ángulos en radianes.
 */

import type { BiomeId } from './biomes'
import type { Calibration } from './calibration'

export type ContainerKind = 'dome' | 'sphere' | 'cylinder' | 'box'
export type SubstrateMaterial = 'gravel' | 'sand' | 'organic' | 'soil'
export type PlantSpeciesId =
  | 'fern' | 'fittonia' | 'creeper' | 'broadleaf' | 'climber' | 'moss'
  | 'ivy' | 'oxalis' | 'hartstongue' | 'sedge'
  | 'cactus' | 'cereus' | 'echeveria' | 'haworthia'
export type RockVariant = 'boulder' | 'slab' | 'pebbles'
export type WoodVariant = 'trunk' | 'branch' | 'roots'
export type ElementCategory = 'plant' | 'moss' | 'rock' | 'wood' | 'water'
export type UseMode = 'creative' | 'ecosystem' | 'experiment'

export interface SubstrateLayer {
  material: SubstrateMaterial
  /** Grosor en dm. El orden del array va de abajo arriba. */
  thickness: number
}

/** Relieve sobre las capas: rejilla cuadrada de alturas (dm) que cubre [-halfExtent, halfExtent]². */
export interface Terrain {
  /** Muestras por lado. */
  size: number
  halfExtent: number
  /** Fila mayor en z: heights[iz * size + ix]. Pueden ser negativas (depresiones). */
  heights: number[]
}

interface ElementBase {
  id: string
  x: number
  z: number
  /** Desplazamiento vertical respecto a la superficie del terreno. */
  yOffset: number
  /** Rotación Euler XYZ. */
  rotation: [number, number, number]
  /** Escala elegida por el usuario. En plantas multiplica al tamaño ecológico. */
  scale: number
  /** Variación procedural determinista del modelo. */
  seed: number
}

export interface PlantElement extends ElementBase {
  category: 'plant' | 'moss'
  variant: PlantSpeciesId
}
export interface RockElement extends ElementBase {
  category: 'rock'
  variant: RockVariant
}
export interface WoodElement extends ElementBase {
  category: 'wood'
  variant: WoodVariant
}
/** Altura retirada (dm) en cada celda del terreno, por su índice en `heights`. */
export type PondBed = Record<string, number>

/** Zona de agua: disco de radio `scale` dm con la lámina a la altura de la superficie local. */
export interface WaterElement extends ElementBase {
  category: 'water'
  variant: 'pond'
  /** Lo que se excavó para ella: se devuelve al terreno al moverla o quitarla. Falta en proyectos antiguos. */
  dug?: PondBed
}
export type DioramaElement = PlantElement | RockElement | WoodElement | WaterElement

export interface EnvironmentSettings {
  /** Temperatura media de la habitación (°C). */
  roomTemperature: number
  /** Semiamplitud de la oscilación diaria de la habitación (°C). */
  temperatureSwing: number
  /** Intensidad luminosa a mediodía sobre el recipiente, 0–1.5 (1 ≈ ventana muy luminosa sin sol directo). */
  lightIntensity: number
  /** Horas de luz por día. */
  photoperiod: number
  /** Apertura de la tapa: 0 = hermético, 1 = abierto. */
  ventilation: number
  /** Humedad relativa que un humidificador externo mantiene en el aire (0–1); null = sin controlar. */
  heldHumidity: number | null
}

/** Diseño del terrario: todo lo que decide el usuario. No contiene estado ecológico. */
export interface DioramaDesign {
  /** Bioma con el que empezó; sin él, tropical. */
  biome?: BiomeId
  container: ContainerKind
  substrate: SubstrateLayer[]
  terrain: Terrain
  elements: DioramaElement[]
  environment: EnvironmentSettings
  /** Semilla global de la simulación. */
  seed: number
  /** Lecturas de un terrario real y el ajuste del modelo que sale de ellas. */
  calibration?: Calibration
}

export const isPlant = (e: DioramaElement): e is PlantElement => e.category === 'plant' || e.category === 'moss'
