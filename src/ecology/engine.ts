import { biomeOf } from '@/domain/biomes'
import { FAUNA_IDS, type FaunaId } from '@/domain/fauna'
import type { DioramaDesign } from '@/domain/types'
import { hash32 } from '@/core/rng'
import { fbm2 } from '@/core/math'
import { adjust } from './adjust'
import { updateBalance } from './balance'
import { exchangeVapor, initializeTemperatures, saturationPressure, updateHumidity, updateTemperatures, vaporCapacity } from './climate'
import { meanSaturation, recordCondensation, recordEnvironment, recordFauna, recordDrainage, recordFertilizer, recordWatering } from './events'
import { updateDiagnoses } from './diagnosis'
import { faunaCount, introduceFauna, noteFauna, updateFauna } from './fauna'
import { updateFungi } from './fungi'
import { type Grid, gridFor, isBuried, maxWater, relativeFertility } from './grid'
import { createHistory, isSampleTime, recordHistory } from './history'
import { settleLight, updateLight, updateLightAverages } from './light'
import { decompose } from './nutrients'
import {
  ADDED_SUBSTRATE_SATURATION, FERTILE_DENSITY, INITIAL_DRAINAGE_FILL, INITIAL_FILM, INITIAL_FUNGI, INITIAL_HUMIDITY, INITIAL_MOISTURE_VARIATION,
  INITIAL_PLANT_SIZE, INITIAL_START_MINUTES,
} from './params'
import { createPlant, refreshStress, surroundings, updatePlants } from './plants'
import { prune } from './prune'
import { type EcoAction, type EcologyEngine, type EcoState, type EcoSummary, GRID_SIZE, STEP_MINUTES } from './types'
import { balancePonds, irrigate, moistureAround, moveSoilWater, returnCondensate, totalWater } from './water'

export { totalWater }

const zeros = () => new Array<number>(GRID_SIZE * GRID_SIZE).fill(0)

export function createEcoState(
  design: DioramaDesign,
  options: { startMinutes?: number; plantSize?: number | Record<string, number>; fauna?: Partial<Record<FaunaId, number>> } = {},
): EcoState {
  const grid = gridFor(design)
  const { environment: env } = design
  const state: EcoState = {
    version: 4,
    minutes: options.startMinutes ?? INITIAL_START_MINUTES,
    rng: hash32(design.seed, 0xec0),
    cells: {
      active: Array.from(grid.isActive), soilWater: zeros(), soilCapacity: Array.from(grid.capacity), nutrients: Array.from(grid.initialNutrients),
      organic: Array.from(grid.initialOrganic), fungi: zeros(), temperature: zeros(), light: zeros(), humidity: zeros(), cover: zeros(), springtails: zeros(), isopods: zeros(),
    },
    air: { temperature: env.roomTemperature, vapor: 0, humidity: INITIAL_HUMIDITY },
    glassTemperature: env.roomTemperature,
    glassWater: INITIAL_FILM * grid.glassArea * (1 - Math.min(1, Math.max(0, env.ventilation))),
    condensation: 0,
    drainageWater: INITIAL_DRAINAGE_FILL * grid.drainageCapacity,
    ponds: {},
    daylight: 0,
    plants: {},
    fungi: [],
    ledger: { input: 0, lost: 0 },
    events: [],
    nextEventId: 1,
    history: createHistory(),
    diagnoses: [],
    balance: { hours: 0, best: 0 },
  }
  const { saturation: wetness } = biomeOf(design)
  for (const c of grid.active) {
    const patch = 1 + INITIAL_MOISTURE_VARIATION * fbm2(grid.x[c] * 1.7, grid.z[c] * 1.7, design.seed + 907, 2)
    state.cells.soilWater[c] = grid.capacity[c] * wetness * patch
    if (grid.capacity[c] > 0) state.cells.fungi[c] = INITIAL_FUNGI
  }
  for (const pond of grid.ponds) state.ponds[pond.id] = pond.capacity
  updateLight(state, grid, env)
  initializeTemperatures(state, grid, env)
  state.air.vapor = INITIAL_HUMIDITY * vaporCapacity(grid.airVolume, state.air.temperature) * saturationPressure(state.air.temperature)
  state.ledger.input = totalWater(state)
  const { plantSize } = options
  addMissingPlants(state, grid, design, (id) => (typeof plantSize === 'number' ? plantSize : plantSize?.[id]) ?? INITIAL_PLANT_SIZE)
  updateHumidity(state, grid, env)
  for (const id of FAUNA_IDS) introduceFauna(state, grid, id, options.fauna?.[id] ?? 0)
  refresh(state, grid, design)
  if (isSampleTime(state.minutes)) recordHistory(state, summarize(state, design))
  return state
}

/** Da de alta las plantas del diseño que aún no tienen estado, con la luz media que les toca por su posición. */
function addMissingPlants(state: EcoState, grid: Grid, design: DioramaDesign, sizeOf: (id: string) => number): void {
  const added: number[] = []
  grid.plants.forEach((g, i) => {
    if (state.plants[g.id]) return
    state.plants[g.id] = createPlant(g, sizeOf(g.id), 0, state, grid)
    added.push(i)
  })
  if (added.length === 0) return
  settleLight(state, grid, design.environment, added)
}

/** Recalcula lo derivado para que una edición se vea bien también en pausa. */
function refresh(state: EcoState, grid: Grid, design: DioramaDesign): void {
  updateLight(state, grid, design.environment)
  updateHumidity(state, grid, design.environment)
  refreshStress(state, grid)
  updateDiagnoses(state, grid, design.environment)
}

export function stepEcosystem(state: EcoState, design: DioramaDesign): void {
  const grid = gridFor(design)
  const { environment: env } = design
  state.minutes += STEP_MINUTES
  updateLight(state, grid, env)
  updateLightAverages(state, grid)
  updateTemperatures(state, grid, env)

  const condensation = state.condensation
  exchangeVapor(state, grid, env)
  returnCondensate(state, grid)
  balancePonds(state, grid)
  moveSoilWater(state, grid)
  updateHumidity(state, grid, env)

  const deaths = updatePlants(state, grid)
  decompose(state, grid)
  updateFungi(state, grid)
  updateFauna(state, grid)

  recordCondensation(state, grid, condensation)
  recordEnvironment(state, grid, STEP_MINUTES)
  if (isSampleTime(state.minutes)) {
    recordHistory(state, summarize(state, design))
    noteFauna(state)
    updateDiagnoses(state, grid, env)
    // Con la humedad sostenida desde fuera el equilibrio no es del ecosistema.
    if (env.heldHumidity === null) updateBalance(state)
    else state.balance.hours = 0
    // Quien pausa tras una muerte debe encontrarla ya en los diagnósticos.
  } else if (deaths > 0) updateDiagnoses(state, grid, env)
}

export function advanceEcosystem(state: EcoState, design: DioramaDesign, minutes: number): void {
  const steps = Math.floor(minutes / STEP_MINUTES)
  for (let i = 0; i < steps; i++) stepEcosystem(state, design)
}

const surplus = (state: EcoState, grid: Grid): number => Math.max(0, state.drainageWater - grid.drainageCapacity)

export function applyEcoAction(state: EcoState, design: DioramaDesign, action: EcoAction): void {
  const grid = gridFor(design)
  if (action.type === 'water') {
    const liters = irrigate(state, grid, action)
    if (liters > 0) recordWatering(state, grid, liters)
  } else if (action.type === 'introduce') {
    const count = introduceFauna(state, grid, action.fauna, action.count)
    if (count > 0) recordFauna(state, action.fauna, 'introduced', count)
  } else if (action.type === 'drain') {
    const liters = surplus(state, grid)
    state.drainageWater = Math.min(state.drainageWater, grid.drainageCapacity)
    state.ledger.lost += liters
    if (liters > 0) recordDrainage(state, liters)
  } else if (action.type === 'prune') prune(state, grid, action.ids)
  else if (action.type !== 'fertilize') adjust(state, design, action)
  else if (Number.isFinite(action.units) && action.units > 0) {
    const share = action.units / grid.active.length
    for (const c of grid.active) state.cells.nutrients[c] += share
    recordFertilizer(state, action.units, meanFertility(state, grid))
  }
  refresh(state, grid, design)
}

export const soilMoistureAt = (state: EcoState, design: DioramaDesign, x: number, z: number, radius: number): number => moistureAround(state, gridFor(design), x, z, radius)

/** Lo que recibe una planta donde está; null si no existe. */
export function plantConditions(state: EcoState, design: DioramaDesign, id: string): { light: number; soil: number; air: number; temperature: number } | null {
  const grid = gridFor(design)
  const geometry = grid.plants.find((g) => g.id === id)
  const plant = state.plants[id]
  if (!geometry || !plant) return null
  const { soil, humidity, temperature } = surroundings(state, grid, geometry)
  return { light: plant.lightAverage, soil, air: humidity, temperature }
}

/** Abono que sube la fertilidad media en `rise` (1 = suelo fértil). */
export const fertilizerUnits = (design: DioramaDesign, rise: number): number => rise * FERTILE_DENSITY * gridFor(design).activeArea

/** Vuelve a diagnosticar sin avanzar el tiempo: hace falta con archivos anteriores a los diagnósticos. */
export const reviewDiagnoses = (state: EcoState, design: DioramaDesign): void => {
  const grid = gridFor(design)
  updateLight(state, grid, design.environment)
  updateDiagnoses(state, grid, design.environment)
}

const meanFertility = (state: EcoState, grid: Grid): number => {
  let sum = 0
  for (const c of grid.active) sum += state.cells.nutrients[c]
  return relativeFertility(sum / grid.active.length, grid.cellArea)
}

export function syncEcoState(state: EcoState, design: DioramaDesign): void {
  const grid = gridFor(design)
  syncSubstrate(state, grid, Math.min(ADDED_SUBSTRATE_SATURATION, biomeOf(design).saturation))
  syncAir(state, grid)

  for (const id of Object.keys(state.ponds)) {
    const pond = grid.ponds.find((p) => p.id === id)
    if (!pond) {
      state.ledger.lost += state.ponds[id]
      delete state.ponds[id]
    } else if (state.ponds[id] > pond.capacity) {
      state.drainageWater += state.ponds[id] - pond.capacity
      state.ponds[id] = pond.capacity
    }
  }
  for (const pond of grid.ponds) {
    if (state.ponds[pond.id] !== undefined) continue
    state.ponds[pond.id] = pond.capacity
    state.ledger.input += pond.capacity
  }

  const kept = new Map(grid.plants.map((g) => [g.id, g.spec.id]))
  for (const id of Object.keys(state.plants)) if (kept.get(id) !== state.plants[id].species) delete state.plants[id]
  addMissingPlants(state, grid, design, () => INITIAL_PLANT_SIZE)

  const half = (grid.cellSize * GRID_SIZE) / 2
  state.fungi = state.fungi.filter((b) => {
    const ix = Math.floor((b.x + half) / grid.cellSize)
    const iz = Math.floor((b.z + half) / grid.cellSize)
    return ix >= 0 && iz >= 0 && ix < GRID_SIZE && iz < GRID_SIZE && grid.isActive[iz * GRID_SIZE + ix] === 1 && !isBuried(grid, b.x, b.z)
  })
  refresh(state, grid, design)
}

/**
 * Sustrato añadido: llega húmedo y con su fertilidad (entra en el balance). Sustrato retirado: se lleva
 * su parte de agua y nutrientes. Lo que contenían las celdas que quedan fuera del recipiente se reparte.
 */
function syncSubstrate(state: EcoState, grid: Grid, added: number): void {
  const { cells } = state
  let water = 0, nutrients = 0, organic = 0
  const fauna: Record<FaunaId, number> = { springtails: 0, isopods: 0 }
  for (let c = 0; c < grid.isActive.length; c++) {
    const next = grid.capacity[c]
    const previous = cells.soilCapacity[c]
    if (!grid.isActive[c]) {
      water += cells.soilWater[c]
      nutrients += cells.nutrients[c]
      organic += cells.organic[c]
      for (const id of FAUNA_IDS) fauna[id] += cells[id][c]
      for (const field of [cells.soilWater, cells.nutrients, cells.organic, cells.fungi, cells.temperature, cells.light, cells.humidity, cells.cover, cells.springtails, cells.isopods]) field[c] = 0
    } else {
      if (!cells.active[c]) cells.temperature[c] = state.air.temperature
      if (next > previous) {
        const share = (next - previous) / next
        const moisture = (next - previous) * added
        cells.soilWater[c] += moisture
        state.ledger.input += moisture
        cells.nutrients[c] += grid.initialNutrients[c] * share
        cells.organic[c] += grid.initialOrganic[c] * share
        if (previous === 0) cells.fungi[c] = INITIAL_FUNGI
      } else if (next < previous) {
        const kept = next / previous
        state.ledger.lost += cells.soilWater[c] * (1 - kept)
        cells.soilWater[c] *= kept
        cells.nutrients[c] *= kept
        cells.organic[c] *= kept
      }
    }
    cells.active[c] = grid.isActive[c]
    cells.soilCapacity[c] = next
  }
  for (const c of grid.active) {
    cells.soilWater[c] += water / grid.active.length
    cells.nutrients[c] += nutrients / grid.active.length
    cells.organic[c] += organic / grid.active.length
    for (const id of FAUNA_IDS) cells[id][c] += fauna[id] / grid.active.length
    const overflow = cells.soilWater[c] - maxWater(grid.capacity[c])
    if (overflow > 0) {
      cells.soilWater[c] -= overflow
      state.drainageWater += overflow
    }
  }
}

/** Si cambia el volumen de aire, sale o entra aire con la misma humedad. */
function syncAir(state: EcoState, grid: Grid): void {
  if (state.air.humidity <= 0) return
  const vapor = state.air.humidity * vaporCapacity(grid.airVolume, state.air.temperature) * saturationPressure(state.air.temperature)
  const change = vapor - state.air.vapor
  if (change > 0) state.ledger.input += change
  else state.ledger.lost -= change
  state.air.vapor = vapor
}

export function summarize(state: EcoState, design: DioramaDesign): EcoSummary {
  const grid = gridFor(design)
  const { cells } = state
  const count = grid.active.length
  let light = 0, organic = 0
  for (const c of grid.active) {
    light += cells.light[c]
    organic += cells.organic[c]
  }
  const plants = Object.values(state.plants)
  let health = 0, weight = 0, alive = 0
  for (const p of plants) {
    if (!p.alive) continue
    alive++
    health += p.health * p.size
    weight += p.size
  }
  return {
    airTemperature: state.air.temperature,
    airHumidity: state.air.humidity,
    soilMoisture: meanSaturation(state, grid),
    light: light / count,
    nutrients: meanFertility(state, grid),
    organic: organic / (count * grid.cellArea),
    plantHealth: weight > 0 ? health / weight : null,
    plantCount: plants.length,
    aliveCount: alive,
    condensation: state.condensation,
    fauna: { springtails: faunaCount(state, 'springtails'), isopods: faunaCount(state, 'isopods') },
    totalWater: totalWater(state),
    surplusWater: surplus(state, grid),
  }
}

export const ecology = {
  createEcoState, stepEcosystem, advanceEcosystem, applyEcoAction, syncEcoState, summarize, totalWater,
} satisfies EcologyEngine
