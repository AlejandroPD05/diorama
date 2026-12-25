import { clamp, clamp01, smoothstep } from '@/core/math'
import { dislikesHumidAir, type Tolerance } from '@/domain/species'
import { recordDeath, recordDecomposition, recordDeterioration, recordNewLeaf } from './events'
import { type Grid, type PlantGeometry, saturation } from './grid'
import {
  COLIMITATION, CORPSE_TAU_DAYS, DIEBACK_HEALTH, DIEBACK_RATE, DRY_AIR_WILT, DT_DAY, FREE_CROWDING, HEALTH_RATE, HEALTHY_RESPONSE, HUMID_AIR_HARM, HUMID_AIR_PENALTY,
  HYDRATION_GAIN_HOURS, HYDRATION_LOSS_HOURS, INITIAL_PLANT_HEALTH, LEAF_MIN_HEALTH, LEAVES_AT_FULL_SIZE, LETHAL_TARGET,
  LIMITING_THRESHOLD, MAX_SPREAD, MIN_PLANT_SIZE, NUTRIENT_MAINTENANCE, relaxation, STRESS_LITTER, WILT_DAMAGE,
} from './params'
import { biomass, dropLitter, nutrientResponse, rootFertility, takeNutrients } from './nutrients'
import { type EcoState, type PlantState, STRESS_FACTORS, type StressFactor } from './types'

/** Respuesta al defecto (0 en el mínimo letal, 1 en el óptimo inferior) y al exceso (1 en el óptimo superior, 0 en el máximo letal). */
export const deficitResponse = (x: number, t: Tolerance): number => smoothstep(t[0], t[1], x)
export const excessResponse = (x: number, t: Tolerance): number => 1 - smoothstep(t[2], t[3], x)

const FACTORS: readonly StressFactor[] = STRESS_FACTORS
/** Respuestas de la planta en curso, en el orden de FACTORS. Se reescribe entera en cada evaluación. */
const responses = new Float64Array(FACTORS.length)

/** Media ponderada por raíces de la saturación, la humedad y la temperatura que rodean a la planta. */
const local = { soil: 0, humidity: 0, temperature: 0 }
function sampleSurroundings(state: EcoState, grid: Grid, g: PlantGeometry): void {
  const { cells } = state
  local.soil = 0
  local.humidity = 0
  local.temperature = 0
  for (let k = g.rootFrom; k < g.rootTo; k++) {
    const c = grid.rootCell[k]
    const w = grid.rootWeight[k]
    local.soil += w * saturation(cells.soilWater[c], grid.capacity[c])
    local.humidity += w * cells.humidity[c]
    local.temperature += w * cells.temperature[c]
  }
  local.temperature = (local.temperature + state.air.temperature) / 2
}

/** Condiciones que rodean a una planta, para explicarlas. */
export function surroundings(state: EcoState, grid: Grid, g: PlantGeometry): { soil: number; humidity: number; temperature: number } {
  sampleSurroundings(state, grid, g)
  return { ...local }
}

const GAIN_STEP = relaxation(HYDRATION_GAIN_HOURS)

function updateHydration(p: PlantState, g: PlantGeometry): void {
  const supply = deficitResponse(local.soil, g.spec.soilMoisture)
  const target = supply * (1 - DRY_AIR_WILT * (1 - deficitResponse(local.humidity, g.spec.airHumidity)))
  p.hydration += (target - p.hydration) * (target < p.hydration ? relaxation(HYDRATION_LOSS_HOURS * (g.spec.waterStorage ?? 1)) : GAIN_STEP)
}

/** Escribe en `responses` lo bien que cubre el entorno cada necesidad de la planta. Requiere `sampleSurroundings`. */
function respond(state: EcoState, grid: Grid, i: number, p: PlantState): void {
  const g = grid.plants[i]
  const s = g.spec
  responses[0] = deficitResponse(p.lightAverage, s.light)
  responses[1] = excessResponse(p.lightAverage, s.light)
  // La sequía se nota por el suelo y, con retraso, por la turgencia. Quien guarda agua apenas nota el suelo.
  const direct = 0.5 / (s.waterStorage ?? 1)
  responses[2] = direct * deficitResponse(local.soil, s.soilMoisture) + (1 - direct) * p.hydration
  responses[3] = excessResponse(local.soil, s.soilMoisture)
  responses[4] = deficitResponse(local.humidity, s.airHumidity)
  responses[5] = deficitResponse(local.temperature, s.temperature)
  responses[6] = excessResponse(local.temperature, s.temperature)
  responses[7] = nutrientResponse(rootFertility(state, grid, g))
  responses[8] = 1 - (1 - s.crowdingTolerance) * clamp01(grid.scratch.crowding[i] - FREE_CROWDING)
  responses[9] = dislikesHumidAir(s) ? 1 - HUMID_AIR_HARM * (1 - excessResponse(local.humidity, s.airHumidity)) : 1
}

/** Tensión (0–1) que causa cada factor en una planta. Solo lee. */
export function tensions(state: EcoState, grid: Grid, i: number): { factor: StressFactor; stress: number }[] {
  const g = grid.plants[i]
  sampleSurroundings(state, grid, g)
  respond(state, grid, i, state.plants[g.id])
  return FACTORS.map((factor, f) => ({ factor, stress: clamp01(1 - responses[f]) }))
}

/** Evalúa todos los factores; deja en la planta el dominante y devuelve la respuesta mínima. */
function evaluate(state: EcoState, grid: Grid, i: number, p: PlantState): number {
  respond(state, grid, i, p)
  let worst = 0
  for (let f = 1; f < responses.length; f++) if (responses[f] < responses[worst]) worst = f
  p.stress = clamp01(1 - responses[worst])
  p.limiting = p.stress >= LIMITING_THRESHOLD ? FACTORS[worst] : null
  return responses[worst]
}

/** Mínimo de Liebig suavizado: manda el factor peor, pero los demás también frenan. */
function growthResponse(minimum: number, g: PlantGeometry): number {
  // El último factor, el aire saturado, solo cuenta en las especies a las que daña.
  const count = dislikesHumidAir(g.spec) ? responses.length : responses.length - 1
  let sum = 0
  for (let f = 0; f < count; f++) sum += responses[f]
  const mean = sum / count
  const humid = 1 - HUMID_AIR_PENALTY * (1 - excessResponse(local.humidity, g.spec.airHumidity))
  return minimum * (1 - COLIMITATION + COLIMITATION * mean) * humid
}

/** Devuelve cuántas plantas mueren en este paso. */
export function updatePlants(state: EcoState, grid: Grid): number {
  let deaths = 0
  for (let i = 0; i < grid.plants.length; i++) {
    const g = grid.plants[i]
    const p = state.plants[g.id]
    if (!p) continue
    if (p.alive) {
      live(state, grid, i, p)
      if (!p.alive) deaths++
    } else decay(state, grid, g, p)
  }
  return deaths
}

function live(state: EcoState, grid: Grid, i: number, p: PlantState): void {
  const g = grid.plants[i]
  const s = g.spec
  sampleSurroundings(state, grid, g)
  updateHydration(p, g)
  const minimum = evaluate(state, grid, i, p)
  p.ageDays += DT_DAY

  // Salud: persigue un objetivo que depende del peor factor; bajo ~0,17 el objetivo es negativo y acaba muriendo.
  const target = Math.min(1, LETHAL_TARGET + ((1 - LETHAL_TARGET) * minimum) / HEALTHY_RESPONSE)
  const healthRate = HEALTH_RATE * (1 + WILT_DAMAGE * (1 - p.hydration) ** 2) * g.temperament * DT_DAY
  const before = p.health
  p.health = clamp01(p.health + (target - p.health) * healthRate)
  recordDeterioration(state, p, before)
  if (p.health <= 0) {
    p.alive = false
    p.hydration = 0
    p.growthPerDay = 0
    recordDeath(state, p)
    return
  }

  const response = growthResponse(minimum, g)
  const vitality = p.health * (0.3 + 0.7 * p.hydration)
  const growth = s.growthRate * response * vitality * (1 - p.size)
  const dieback = p.health < DIEBACK_HEALTH ? DIEBACK_RATE * (1 - p.health / DIEBACK_HEALTH) : 0
  const relative = growth - dieback
  p.size = clamp(p.size * (1 + relative * DT_DAY), MIN_PLANT_SIZE, 1)
  p.growthPerDay += (relative - p.growthPerDay) * DT_DAY

  if (s.spreadRate > 0) {
    const limit = Math.max(MAX_SPREAD * g.scale, 1e-6)
    const advance = s.spreadRate * response * vitality * Math.max(0, 1 - p.spread / limit) - p.spread * dieback
    p.spread = Math.max(0, p.spread + advance * DT_DAY)
  }

  const leafArea = (p.size * g.scale) ** 2
  const demand = NUTRIENT_MAINTENANCE + (1 - NUTRIENT_MAINTENANCE) * response
  takeNutrients(state, grid, g, s.nutrientUse * leafArea * demand * DT_DAY)
  dropLitter(state, grid, g, biomass(g, p.size) * s.litterRate * (1 + STRESS_LITTER * (1 - p.health)) * DT_DAY)

  const potentialLeaves = Math.floor(p.size * LEAVES_AT_FULL_SIZE[p.species])
  if (potentialLeaves > p.leaves && p.health >= LEAF_MIN_HEALTH) {
    p.leaves = potentialLeaves
    recordNewLeaf(state, p)
  }
}

const CORPSE_STEP = 1 - Math.exp(-DT_DAY / CORPSE_TAU_DAYS)

/** La planta muerta encoge y su biomasa pasa íntegra al suelo como materia orgánica. */
function decay(state: EcoState, grid: Grid, g: PlantGeometry, p: PlantState): void {
  p.daysDead += DT_DAY
  const before = p.size
  const after = before * (1 - CORPSE_STEP)
  dropLitter(state, grid, g, biomass(g, before) - biomass(g, after))
  p.size = after
  p.spread *= 1 - CORPSE_STEP
  recordDecomposition(state, p, before)
}

/** Estado inicial de una planta recién colocada en un entorno ya simulado. */
export function createPlant(g: PlantGeometry, size: number, light: number, state: EcoState, grid: Grid): PlantState {
  const s = clamp(size, MIN_PLANT_SIZE, 1)
  sampleSurroundings(state, grid, g)
  return {
    id: g.id,
    species: g.spec.id,
    size: s,
    health: INITIAL_PLANT_HEALTH,
    // Se planta recién regada: parte turgente salvo que el suelo esté seco.
    hydration: 0.5 + 0.5 * deficitResponse(local.soil, g.spec.soilMoisture),
    alive: true,
    daysDead: 0,
    ageDays: 0,
    spread: 0,
    lightAverage: light,
    growthPerDay: 0,
    limiting: null,
    stress: 0,
    leaves: Math.floor(s * LEAVES_AT_FULL_SIZE[g.spec.id]),
  }
}

/** Recalcula factor limitante y tensión sin avanzar el tiempo. */
export function refreshStress(state: EcoState, grid: Grid): void {
  for (let i = 0; i < grid.plants.length; i++) {
    const p = state.plants[grid.plants[i].id]
    if (!p?.alive) continue
    sampleSurroundings(state, grid, grid.plants[i])
    evaluate(state, grid, i, p)
  }
}
