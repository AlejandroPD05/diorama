import { clamp } from '@/core/math'
import type { DioramaDesign } from '@/domain/types'
import { meanSaturation, recordAdjustment } from './events'
import { type Grid, gridFor, relativeFertility, saturation } from './grid'
import { settleLight } from './light'
import { ADJUSTABLE, LEAVES_AT_FULL_SIZE, MAX_SATURATION, MIN_PLANT_SIZE } from './params'
import { createPlant } from './plants'
import type { AdjustableMetric, EcoAction, EcoState } from './types'

/** Lleva la humedad media del sustrato a `target` sin igualar las zonas: las húmedas siguen siéndolo. */
function setSoil(state: EcoState, grid: Grid, target: number): void {
  const { soilWater } = state.cells
  const mean = meanSaturation(state, grid)
  let change = 0
  for (const c of grid.active) {
    const capacity = grid.capacity[c]!
    if (capacity <= 0) continue
    const s = saturation(soilWater[c]!, capacity)
    const next = target <= mean ? s * (mean > 0 ? target / mean : 0) : s + (MAX_SATURATION - s) * ((target - mean) / (MAX_SATURATION - mean))
    change += (next - s) * capacity
    soilWater[c] = next * capacity
  }
  // Con el fondo inundado el suelo se volvería a encharcar en unas horas: secarlo también lo vacía.
  const flooded = target <= 1 ? Math.max(0, state.drainageWater - grid.drainageCapacity) : 0
  state.drainageWater -= flooded
  book(state, change - flooded)
}

function setNutrients(state: EcoState, grid: Grid, target: number): void {
  const { nutrients } = state.cells
  let sum = 0
  for (const c of grid.active) sum += nutrients[c]!
  const mean = relativeFertility(sum / grid.active.length, grid.cellArea)
  if (target <= mean) for (const c of grid.active) nutrients[c]! *= mean > 0 ? target / mean : 0
  else {
    const share = (sum / grid.active.length) * (target / mean - 1)
    // Sin nada que escalar se reparte por igual.
    const flat = target / relativeFertility(1, grid.cellArea)
    for (const c of grid.active) nutrients[c]! = mean > 0 ? nutrients[c]! + share : flat
  }
}

const book = (state: EcoState, liters: number) => {
  if (liters >= 0) state.ledger.input += liters
  else state.ledger.lost -= liters
}

const SETTERS: Record<AdjustableMetric, (state: EcoState, grid: Grid, target: number) => void> = { soil: setSoil, nutrients: setNutrients }

/** Forzar una magnitud o un tamaño no existe en un terrario real y rompe la racha de equilibrio. Replantar donde ha muerto algo, no. */
export function adjust(state: EcoState, design: DioramaDesign, action: Extract<EcoAction, { type: 'set' | 'grow' | 'renew' }>): void {
  const grid = gridFor(design)
  if (action.type === 'set') {
    const [min, max] = ADJUSTABLE[action.metric]
    if (!Number.isFinite(action.value) || !grid.active.some((c) => grid.capacity[c]! > 0)) return
    const value = clamp(action.value, min, max)
    SETTERS[action.metric](state, grid, value)
    recordAdjustment(state, action.metric, value)
  } else if (action.type === 'grow') {
    for (const [id, size] of Object.entries(action.sizes)) {
      const plant = state.plants[id]
      if (!plant?.alive || !Number.isFinite(size)) continue
      plant.size = clamp(size, MIN_PLANT_SIZE, 1)
      plant.leaves = Math.floor(plant.size * LEAVES_AT_FULL_SIZE[plant.species])
    }
  } else {
    const renewed = grid.plants.flatMap((g, i) => (action.ids.includes(g.id) && state.plants[g.id] ? [i] : []))
    for (const i of renewed) state.plants[grid.plants[i]!.id] = createPlant(grid.plants[i]!, action.size, 0, state, grid)
    settleLight(state, grid, design.environment, renewed)
    return
  }
  state.balance.hours = 0
}
