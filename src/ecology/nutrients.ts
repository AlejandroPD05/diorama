import { smoothstep } from '@/core/math'
import { FAUNA } from '@/domain/fauna'
import { faunaShare } from './fauna'
import { type Grid, type PlantGeometry, relativeFertility, saturation } from './grid'
import { BIOMASS_DENSITY, DECOMPOSITION_RATE, DT_DAY, FUNGAL_DECOMPOSITION, MAX_UPTAKE_FRACTION, MINERALIZATION, NUTRIENT_HALF_SATURATION, NUTRIENT_RESERVE } from './params'
import type { EcoState } from './types'

/** Biomasa (unidades de materia orgánica) de una planta de tamaño `size`. Crece con el área de copa y algo con la altura. */
export const biomass = (g: PlantGeometry, size: number): number =>
  BIOMASS_DENSITY * (size * g.scale * g.spec.maxRadius) ** 2 * Math.sqrt(g.spec.maxHeight * g.scale)

/** Actividad microbiana según la saturación: nula en seco, máxima en húmedo y frenada sin oxígeno. */
export const moistureActivity = (sat: number): number => smoothstep(0.05, 0.5, sat) * (1 - 0.7 * smoothstep(0.95, 1.25, sat))

/** Q10 = 2 respecto a 22 °C, con parada progresiva cerca de 0 °C y por encima de 45 °C. */
export const temperatureActivity = (celsius: number): number =>
  2 ** ((celsius - 22) / 10) * smoothstep(-2, 6, celsius) * (1 - smoothstep(42, 55, celsius))

/** La materia orgánica se consume; una fracción se mineraliza y el resto sale del sistema (CO₂) o queda inerte. */
export function decompose(state: EcoState, grid: Grid): void {
  const { cells } = state
  for (const c of grid.active) {
    cells.organic[c] += grid.woodLitter[c] * DT_DAY
    const activity = moistureActivity(saturation(cells.soilWater[c], grid.capacity[c])) * temperatureActivity(cells.temperature[c])
    // Hongos y fauna trocean los restos: aceleran lo que ya hacen los microbios.
    const helpers = 1 + FUNGAL_DECOMPOSITION * cells.fungi[c]
      + FAUNA.springtails.decomposition * faunaShare(state, grid, 'springtails', c) + FAUNA.isopods.decomposition * faunaShare(state, grid, 'isopods', c)
    const rate = Math.min(0.5, DECOMPOSITION_RATE * activity * helpers * DT_DAY)
    const consumed = cells.organic[c] * rate
    cells.organic[c] -= consumed
    cells.nutrients[c] += consumed * MINERALIZATION
  }
}

/** Fertilidad relativa media en la zona de raíces. */
export function rootFertility(state: EcoState, grid: Grid, g: PlantGeometry): number {
  let sum = 0
  for (let k = g.rootFrom; k < g.rootTo; k++) sum += grid.rootWeight[k] * state.cells.nutrients[grid.rootCell[k]]
  return relativeFertility(sum, grid.cellArea)
}

/** Michaelis-Menten normalizada para valer 1 con suelo fértil, con un mínimo sostenido por las reservas. */
export const nutrientResponse = (fertility: number): number =>
  Math.min(1, NUTRIENT_RESERVE + ((1 - NUTRIENT_RESERVE) * fertility * (1 + NUTRIENT_HALF_SATURATION)) / (fertility + NUTRIENT_HALF_SATURATION))

/** Extrae hasta `amount` unidades de la zona de raíces y devuelve lo realmente absorbido. */
export function takeNutrients(state: EcoState, grid: Grid, g: PlantGeometry, amount: number): number {
  const { nutrients } = state.cells
  let taken = 0
  for (let k = g.rootFrom; k < g.rootTo; k++) {
    const c = grid.rootCell[k]
    const q = Math.min(amount * grid.rootWeight[k], nutrients[c] * MAX_UPTAKE_FRACTION)
    nutrients[c] -= q
    taken += q
  }
  return taken
}

export function dropLitter(state: EcoState, grid: Grid, g: PlantGeometry, amount: number): void {
  for (let k = g.rootFrom; k < g.rootTo; k++) state.cells.organic[grid.rootCell[k]] += amount * grid.rootWeight[k]
}
