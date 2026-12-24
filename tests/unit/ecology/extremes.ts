import { expect } from 'vitest'
import { SPECIES } from '@/domain/species'
import type { ContainerKind, EnvironmentSettings, PlantSpeciesId } from '@/domain/types'
import { advanceEcosystem, applyEcoAction, createEcoState } from '@/ecology'
import { design, plant, pond, rock, violations, waterError } from './helpers'

const everything = [
  ...(Object.keys(SPECIES) as PlantSpeciesId[]).map((species, i) => plant(species, species, Math.cos(i) * 0.6, Math.sin(i) * 0.6)),
  plant('overlapping', 'fern', Math.cos(1) * 0.6, Math.sin(1) * 0.6), plant('outside', 'moss', 9, 9), pond('pond', 0, 0), rock('rock', 0.2, 0.2),
]

export type Extreme = [name: string, environment: Partial<EnvironmentSettings>, watering: number, container: ContainerKind]

export const extremes: Extreme[] = [
  ['horno abierto', { roomTemperature: 45, temperatureSwing: 12, lightIntensity: 1.5, photoperiod: 24, ventilation: 1 }, 0, 'dome'],
  ['helada', { roomTemperature: -8, temperatureSwing: 10, lightIntensity: 0, photoperiod: 0, ventilation: 0 }, 0, 'sphere'],
  ['inundación sellada', { roomTemperature: 30, temperatureSwing: 8, lightIntensity: 1.5, photoperiod: 16, ventilation: 0 }, 0.3, 'cylinder'],
  ['riego y tapa abierta', { roomTemperature: 22, temperatureSwing: 15, ventilation: 1 }, 0.1, 'box'],
]

export function survivesExtreme([, environment, watering, container]: Extreme): void {
  const d = design(everything, environment, { container, relief: 0.25 })
  const s = createEcoState(d, { plantSize: 0.6 })
  applyEcoAction(s, d, { type: 'introduce', fauna: 'springtails', count: 200 })
  applyEcoAction(s, d, { type: 'introduce', fauna: 'isopods', count: 40 })
  const bad = new Set(violations(s))
  for (let day = 0; day < 120; day++) {
    if (watering > 0) applyEcoAction(s, d, { type: 'water', liters: watering })
    // Tramos de 130 min para muestrear todas las fases del día a lo largo de la prueba.
    for (let k = 0; k < 11; k++) {
      advanceEcosystem(s, d, 130)
      for (const v of violations(s)) bad.add(v)
    }
  }
  expect([...bad]).toEqual([])
  expect(waterError(s)).toBeLessThan(1e-9)
  expect(JSON.parse(JSON.stringify(s))).toEqual(s)
}
