import { clamp01, smoothstep } from '@/core/math'
import { FAUNA, FAUNA_IDS, type FaunaId, type FaunaSpec } from '@/domain/fauna'
import { recordFauna } from './events'
import { type Grid, saturation } from './grid'
import { DT_DAY, FAUNA_FUNGI, FAUNA_HIDEOUT } from './params'
import { type EcoState, type FaunaCause, GRID_SIZE } from './types'

/**
 * Fauna del suelo: poblaciones por celda, no individuos. Nacen según lo que hay de comer, mueren si el ambiente no
 * les va o pasan hambre y se reparten hacia donde están mejor. Sus efectos entran como factores de la descomposición y
 * de los hongos, así que la materia sigue saliendo de donde salía: solo cambia el ritmo.
 */

/** Respuestas 0–1 de una celda, en el orden de CAUSES. */
const CAUSES: readonly FaunaCause[] = ['dry-soil', 'flooded', 'dry-air', 'cold', 'heat', 'food']
const FOOD = CAUSES.length - 1
const factors = new Float64Array(CAUSES.length)
const suitability = new Float64Array(GRID_SIZE * GRID_SIZE)
const flow = new Float64Array(GRID_SIZE * GRID_SIZE)

function readFactors(state: EcoState, grid: Grid, spec: FaunaSpec, c: number): void {
  const { cells } = state
  const soil = saturation(cells.soilWater[c], grid.capacity[c])
  const t = cells.temperature[c]
  factors[0] = smoothstep(spec.soilMoisture[0], spec.soilMoisture[1], soil)
  factors[1] = 1 - smoothstep(spec.soilMoisture[2], spec.soilMoisture[3], soil)
  factors[2] = smoothstep(spec.airHumidity[0], spec.airHumidity[1], cells.humidity[c])
  factors[3] = smoothstep(spec.temperature[0], spec.temperature[1], t)
  factors[4] = 1 - smoothstep(spec.temperature[2], spec.temperature[3], t)
  factors[FOOD] = clamp01(
    spec.fungivory * smoothstep(FAUNA_FUNGI[0], FAUNA_FUNGI[1], cells.fungi[c])
    + smoothstep(spec.litter[0], spec.litter[1], cells.organic[c] / grid.cellArea),
  )
}

const comfortOf = () => factors[0] * factors[1] * factors[2] * factors[3] * factors[4]

/** Crecimiento relativo por día de una celda con los factores ya leídos y `crowding` = población / máximo. */
const growthOf = (spec: FaunaSpec, comfort: number, crowding: number): number =>
  spec.birth * comfort * factors[FOOD] * (1 - crowding) - spec.harm * (1 - comfort) ** 2 - spec.starvation * (1 - factors[FOOD]) ** 2

export function faunaCount(state: EcoState, id: FaunaId): number {
  let sum = 0
  for (const n of state.cells[id]) sum += n
  return sum
}

/** Población de una celda respecto a la máxima posible (0–1). */
export const faunaShare = (state: EcoState, grid: Grid, id: FaunaId, c: number): number =>
  Math.min(1, state.cells[id][c] / (FAUNA[id].density * grid.cellArea))

export function updateFauna(state: EcoState, grid: Grid): void {
  for (const id of FAUNA_IDS) {
    const population = state.cells[id]
    let total = 0
    for (const c of grid.active) total += population[c]
    if (total === 0) continue
    const spec = FAUNA[id]
    const max = spec.density * grid.cellArea
    let left = 0
    for (const c of grid.active) {
      readFactors(state, grid, spec, c)
      const comfort = comfortOf()
      suitability[c] = (FAUNA_HIDEOUT + comfort * factors[FOOD]) * (1 - grid.pondCover[c])
      population[c] *= Math.exp(growthOf(spec, comfort, population[c] / max) * DT_DAY)
      left += population[c]
    }
    if (left < 1) {
      const cause = faunaLimit(state, grid, id).cause
      for (const c of grid.active) population[c] = 0
      recordFauna(state, id, 'extinct', 0, cause)
      continue
    }
    spread(population, grid, spec.mobility * DT_DAY)
  }
}

/** Cada vecino pasa al otro en proporción a lo bien que se está allí: en equilibrio la densidad sigue a la idoneidad. */
function spread(population: number[], grid: Grid, rate: number): void {
  flow.fill(0)
  for (let k = 0; k < grid.linkA.length; k++) {
    const a = grid.linkA[k], b = grid.linkB[k]
    const moved = rate * (population[a] * suitability[b] - population[b] * suitability[a])
    flow[a] -= moved
    flow[b] += moved
  }
  for (const c of grid.active) population[c] = Math.max(0, population[c] + flow[c])
}

/** Lo que más frena ahora a una población y su medida, ponderados por dónde están los animales. */
export function faunaLimit(state: EcoState, grid: Grid, id: FaunaId): { cause: FaunaCause; value: number } {
  const spec = FAUNA[id]
  const lack = new Array<number>(CAUSES.length).fill(0)
  let total = 0, soil = 0, air = 0, temperature = 0, litter = 0
  for (const c of grid.active) {
    const n = state.cells[id][c]
    if (n <= 0) continue
    readFactors(state, grid, spec, c)
    total += n
    for (let f = 0; f < CAUSES.length; f++) lack[f] += n * (1 - factors[f]) * (f === FOOD ? spec.starvation : spec.harm)
    soil += n * saturation(state.cells.soilWater[c], grid.capacity[c])
    air += n * state.cells.humidity[c]
    temperature += n * state.cells.temperature[c]
    litter += (n * state.cells.organic[c]) / grid.cellArea
  }
  if (total === 0) return { cause: 'food', value: 0 }
  const cause = CAUSES[lack.indexOf(Math.max(...lack))]
  const measured: Record<FaunaCause, number> = { 'dry-soil': soil, flooded: soil, 'dry-air': air, cold: temperature, heat: temperature, food: litter }
  return { cause, value: measured[cause] / total }
}

/** Suelta animales repartidos por el suelo donde cabe esperar que vivan. Devuelve cuántos caben: sin sustrato, ninguno. */
export function introduceFauna(state: EcoState, grid: Grid, id: FaunaId, count: number): number {
  const spec = FAUNA[id]
  let sum = 0
  for (const c of grid.active) {
    readFactors(state, grid, spec, c)
    suitability[c] = grid.capacity[c] > 0 ? (FAUNA_HIDEOUT + comfortOf() * factors[FOOD]) * (1 - grid.pondCover[c]) : 0
    sum += suitability[c]
  }
  if (!(count > 0) || !Number.isFinite(count) || sum <= 0) return 0
  for (const c of grid.active) state.cells[id][c] += (count * suitability[c]) / sum
  return count
}

/** Anota que una población se ha asentado; se revisa una vez por hora. */
export function noteFauna(state: EcoState): void {
  for (const id of FAUNA_IDS) {
    const count = faunaCount(state, id)
    if (count < FAUNA[id].settled) continue
    const last = state.events.findLast((e) => e.kind === 'fauna' && e.data.fauna === id && e.data.stage !== 'extinct')
    if (last?.data.stage === 'introduced') recordFauna(state, id, 'settled', count)
  }
}
