import { vi } from 'vitest'
import { DEFAULT_ENVIRONMENT, TROPICAL_SUBSTRATE } from '@/domain/demo'
import { createTerrain } from '@/domain/terrain'
import type { ContainerKind, DioramaDesign, DioramaElement, EnvironmentSettings, PlantElement, PlantSpeciesId, SubstrateLayer } from '@/domain/types'
import { type EcoState, stepEcosystem, totalWater } from '@/ecology'

// Son simulaciones de semanas: con la máquina ocupada superan los 5 s por defecto sin que nada vaya mal.
vi.setConfig({ testTimeout: 60_000 })

export const DAY = 1440

export function plant(id: string, variant: PlantSpeciesId, x: number, z: number, scale = 1): PlantElement {
  return { id, category: variant === 'moss' ? 'moss' : 'plant', variant, x, z, yOffset: 0, rotation: [0, 0, 0], scale, seed: 7 }
}

export const pond = (id: string, x: number, z: number, scale = 0.35): DioramaElement =>
  ({ id, category: 'water', variant: 'pond', x, z, yOffset: 0, rotation: [0, 0, 0], scale, seed: 3 })

export const rock = (id: string, x: number, z: number, scale = 1): DioramaElement =>
  ({ id, category: 'rock', variant: 'boulder', x, z, yOffset: 0, rotation: [0, 0, 0], scale, seed: 5 })

export function design(
  elements: DioramaElement[] = [], environment: Partial<EnvironmentSettings> = {},
  options: { container?: ContainerKind; substrate?: SubstrateLayer[]; relief?: number } = {},
): DioramaDesign {
  const container = options.container ?? 'dome'
  return {
    container, elements, seed: 99,
    substrate: options.substrate ?? TROPICAL_SUBSTRATE.map((l) => ({ ...l })),
    terrain: createTerrain(container, 99, options.relief ?? 0),
    environment: { ...DEFAULT_ENVIRONMENT, ...environment },
  }
}

export const withEnvironment = (d: DioramaDesign, environment: Partial<EnvironmentSettings>): DioramaDesign =>
  ({ ...d, environment: { ...d.environment, ...environment } })

/** Error relativo del balance de agua: total frente a entradas menos salidas. */
export const waterError = (s: EcoState): number =>
  Math.abs(totalWater(s) - (s.ledger.input - s.ledger.lost)) / Math.max(s.ledger.input, 1e-9)

export const soilTotal = (s: EcoState): number => s.cells.soilWater.reduce((a, b) => a + b, 0)
export const activeCells = (s: EcoState): number[] => s.cells.active.flatMap((a, c) => (a ? [c] : []))
export const mean = (values: number[]): number => values.reduce((a, b) => a + b, 0) / values.length

/** Avanza `days` días llamando a `observe` tras cada paso. */
export function observe(s: EcoState, d: DioramaDesign, days: number, visit: (s: EcoState) => void): void {
  for (let i = 0; i < days * 144; i++) {
    stepEcosystem(s, d)
    visit(s)
  }
}

/** Comprueba que cada magnitud del estado es finita y está en su rango físico; devuelve las que fallan. */
export function violations(s: EcoState): string[] {
  const bad: string[] = []
  const check = (name: string, v: number, min: number, max: number) => {
    if (!(v >= min && v <= max)) bad.push(`${name}=${v}`)
  }
  for (const c of activeCells(s)) {
    const { cells } = s
    check(`soilWater[${c}]`, cells.soilWater[c], 0, cells.soilCapacity[c] * 1.3 + 1e-9)
    check(`nutrients[${c}]`, cells.nutrients[c], 0, 1e4)
    check(`organic[${c}]`, cells.organic[c], 0, 1e4)
    check(`fungi[${c}]`, cells.fungi[c], 0, 1)
    check(`temperature[${c}]`, cells.temperature[c], -30, 70)
    check(`light[${c}]`, cells.light[c], 0, 1.5)
    check(`humidity[${c}]`, cells.humidity[c], 0, 1)
    check(`cover[${c}]`, cells.cover[c], 0, 1e3)
    check(`springtails[${c}]`, cells.springtails[c], 0, 1e3)
    check(`isopods[${c}]`, cells.isopods[c], 0, 1e3)
  }
  check('vapor', s.air.vapor, 0, 1)
  check('airHumidity', s.air.humidity, 0, 1)
  check('airTemperature', s.air.temperature, -30, 70)
  check('glassTemperature', s.glassTemperature, -30, 70)
  check('glassWater', s.glassWater, 0, 1)
  check('condensation', s.condensation, 0, 1)
  check('drainage', s.drainageWater, 0, 1e3)
  for (const [id, w] of Object.entries(s.ponds)) check(`pond ${id}`, w, 0, 10)
  for (const p of Object.values(s.plants)) {
    check(`${p.id}.size`, p.size, 0, 1)
    check(`${p.id}.health`, p.health, 0, 1)
    check(`${p.id}.hydration`, p.hydration, 0, 1)
    check(`${p.id}.stress`, p.stress, 0, 1)
    check(`${p.id}.spread`, p.spread, 0, 2)
    check(`${p.id}.lightAverage`, p.lightAverage, 0, 3)
    check(`${p.id}.growthPerDay`, p.growthPerDay, -0.2, 0.2)
  }
  for (const b of s.fungi) check(`${b.id}.size`, b.size, 0, 1)
  return bad
}
