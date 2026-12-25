import { clamp } from '@/core/math'
import type { DioramaDesign } from '@/domain/types'
import { meanSaturation } from './events'
import type { EcoAction, EcoState } from './types'
import { cellAt, discCoverage, type Grid, gridFor, maxWater, saturation } from './grid'
import {
  BACKFLOW_RATE, CAPILLARY_RATE, CAPILLARY_TARGET, DOSE, DOWNHILL_BIAS, DRIP_RATE, DT_DAY, EDGE_RETURN_SHARE, FILM_HOLD,
  LATERAL_MAX_FRACTION, LATERAL_RATE, PERCOLATION_RATE, POND_EQUILIBRIUM, POND_REFILL_RATE, POND_SEEP_RATE, RUNOFF_RATE,
} from './params'

/** Agua en todos los depósitos (L). */
export function totalWater(state: EcoState): number {
  let sum = state.air.vapor + state.glassWater + state.drainageWater
  for (const w of state.cells.soilWater) sum += w
  for (const id in state.ponds) sum += state.ponds[id]
  return sum
}

/** Entrega `liters` sobre una celda: la parte que cae en agua libre va al estanque; el resto se infiltra. */
function pourOnCell(state: EcoState, grid: Grid, c: number, liters: number): void {
  let remaining = liters
  if (grid.pondCover[c] > 0) {
    for (const pond of grid.ponds) {
      const k = pond.cells.indexOf(c)
      if (k < 0) continue
      const room = pond.capacity - (state.ponds[pond.id] ?? 0)
      const share = Math.min(remaining, liters * grid.pondCover[c], Math.max(0, room))
      state.ponds[pond.id] = (state.ponds[pond.id] ?? 0) + share
      remaining -= share
    }
  }
  const infiltrated = Math.min(remaining, Math.max(0, maxWater(grid.capacity[c]) - state.cells.soilWater[c]))
  state.cells.soilWater[c] += infiltrated
  state.drainageWater += remaining - infiltrated
}

export function irrigate(state: EcoState, grid: Grid, action: Extract<EcoAction, { type: 'water' }>): number {
  const liters = action.liters
  if (!Number.isFinite(liters) || liters <= 0) return 0
  state.ledger.input += liters
  if (action.x === undefined || action.z === undefined) {
    for (const c of grid.active) pourOnCell(state, grid, c, liters * grid.rainWeight[c])
    return liters
  }
  const radius = Math.max(action.radius ?? 0.3, 0.01)
  let sum = 0
  const cells: number[] = []
  const weights: number[] = []
  for (const c of grid.active) {
    const w = discCoverage(radius, Math.hypot(grid.x[c] - action.x, grid.z[c] - action.z), grid.cellSize, grid.cellArea)
    if (w <= 0) continue
    cells.push(c)
    weights.push(w)
    sum += w
  }
  if (sum > 0) cells.forEach((c, i) => pourOnCell(state, grid, c, (liters * weights[i]) / sum))
  else pourOnCell(state, grid, cellAt(grid, action.x, action.z), liters)
  return liters
}

/** Humedad media del sustrato alrededor de un punto (1 = todo lo que retiene). */
export function moistureAround(state: EcoState, grid: Grid, x: number, z: number, radius: number): number {
  let water = 0, capacity = 0
  for (const c of grid.active) {
    const w = discCoverage(radius, Math.hypot(grid.x[c] - x, grid.z[c] - z), grid.cellSize, grid.cellArea)
    water += state.cells.soilWater[c] * w
    capacity += grid.capacity[c] * w
  }
  return saturation(water, capacity)
}

export interface WateringSpot { x: number; z: number; radius: number }

/** Humedad que tendría el suelo justo después de un riego: la media o, si se riega en un punto, la de esa zona. No toca el estado. */
export function soilAfterWatering(state: EcoState, design: DioramaDesign, liters: number, spot?: WateringSpot): number {
  const grid = gridFor(design)
  const copy: EcoState = { ...state, cells: { ...state.cells, soilWater: [...state.cells.soilWater] }, ponds: { ...state.ponds }, ledger: { ...state.ledger } }
  irrigate(copy, grid, { type: 'water', liters, ...spot })
  return spot ? moistureAround(copy, grid, spot.x, spot.z, spot.radius) : meanSaturation(copy, grid)
}

/** Dosis que deja el suelo más cerca de `target`; 0 si ya está ahí o por encima. */
export function litersFor(state: EcoState, design: DioramaDesign, target: number, spot?: WateringSpot): number {
  const after = (steps: number) => soilAfterWatering(state, design, steps * DOSE.step, spot)
  let low = 0
  let high = Math.round(DOSE.max / DOSE.step)
  if (after(low) >= target) return 0
  while (high - low > 1) {
    const middle = (low + high) >> 1
    if (after(middle) < target) low = middle
    else high = middle
  }
  return (target - after(low) < after(high) - target ? low : high) * DOSE.step
}

/** El agua del cristal vuelve al suelo: casi toda por la pared, el resto goteando. */
export function returnCondensate(state: EcoState, grid: Grid): void {
  if (state.glassWater <= 0) return
  const excess = Math.max(0, state.glassWater - FILM_HOLD * grid.glassArea)
  const falling = excess * RUNOFF_RATE + state.glassWater * DRIP_RATE
  state.glassWater -= falling
  for (const c of grid.active) {
    const share = EDGE_RETURN_SHARE * grid.edgeWeight[c] + (1 - EDGE_RETURN_SHARE) * grid.rainWeight[c]
    pourOnCell(state, grid, c, falling * share)
  }
}

/** Percolación, ascenso capilar, reflujo y difusión lateral. */
export function moveSoilWater(state: EcoState, grid: Grid): void {
  const { soilWater } = state.cells
  const { capacity, active, drainageCapacity } = grid

  // Percolación: se frena a medida que se llena el drenaje.
  const fill = drainageCapacity > 0 ? state.drainageWater / drainageCapacity : 1
  const rate = PERCOLATION_RATE * clamp(4 * (1 - fill), 0, 1)
  let drained = 0
  let capillaryDemand = 0
  let backflowRoom = 0
  for (const c of active) {
    const max = maxWater(capacity[c])
    if (soilWater[c] > max) {
      drained += soilWater[c] - max
      soilWater[c] = max
    }
    if (soilWater[c] > capacity[c]) {
      const q = (soilWater[c] - capacity[c]) * rate
      soilWater[c] -= q
      drained += q
    }
    capillaryDemand += Math.max(0, CAPILLARY_TARGET * capacity[c] - soilWater[c])
    backflowRoom += max - soilWater[c]
  }
  state.drainageWater += drained

  if (state.drainageWater > 0 && capillaryDemand > 0) {
    const wanted = capillaryDemand * CAPILLARY_RATE * DT_DAY
    const wetness = drainageCapacity > 0 ? Math.min(1, state.drainageWater / (0.1 * drainageCapacity)) : 1
    const rise = Math.min(wanted * wetness, state.drainageWater * 0.5) / capillaryDemand
    let raised = 0
    for (const c of active) {
      const q = Math.max(0, CAPILLARY_TARGET * capacity[c] - soilWater[c]) * rise
      soilWater[c] += q
      raised += q
    }
    state.drainageWater -= raised
  }

  // Con el drenaje rebosado el nivel freático sube al sustrato: encharcamiento.
  const flooded = state.drainageWater - drainageCapacity
  if (flooded > 0 && backflowRoom > 0) {
    const fraction = Math.min(1, (flooded * BACKFLOW_RATE) / backflowRoom)
    let raised = 0
    for (const c of active) {
      const q = Math.max(0, maxWater(capacity[c]) - soilWater[c]) * fraction
      soilWater[c] += q
      raised += q
    }
    state.drainageWater -= raised
  }

  for (let k = 0; k < grid.linkA.length; k++) {
    const a = grid.linkA[k]
    const b = grid.linkB[k]
    const small = Math.min(capacity[a], capacity[b])
    if (small <= 0) continue
    const potential = saturation(soilWater[a], capacity[a]) - saturation(soilWater[b], capacity[b]) + DOWNHILL_BIAS * grid.linkDrop[k]
    const from = potential > 0 ? a : b
    const to = potential > 0 ? b : a
    const q = Math.min(
      Math.abs(potential) * LATERAL_RATE * small,
      soilWater[from] * LATERAL_MAX_FRACTION,
      Math.max(0, maxWater(capacity[to]) - soilWater[to]),
    )
    soilWater[from] -= q
    soilWater[to] += q
  }
}

/** Filtración hacia o desde el suelo contiguo y reposición desde el drenaje. */
export function balancePonds(state: EcoState, grid: Grid): void {
  const { soilWater } = state.cells
  for (const pond of grid.ponds) {
    let water = state.ponds[pond.id]
    if (water === undefined || pond.capacity <= 0) continue
    if (water > pond.capacity) {
      state.drainageWater += water - pond.capacity
      water = pond.capacity
    }
    for (let k = 0; k < pond.cells.length; k++) {
      const c = pond.cells[k]
      const capacity = grid.capacity[c]
      if (capacity <= 0) continue
      const gradient = POND_EQUILIBRIUM * (water / pond.capacity) - soilWater[c] / capacity
      const wanted = gradient * POND_SEEP_RATE * DT_DAY * pond.capacity * pond.weights[k]
      const q = wanted > 0
        ? Math.min(wanted, Math.max(0, maxWater(capacity) - soilWater[c]))
        : -Math.min(-wanted, soilWater[c] * 0.05, pond.capacity - water)
      water -= q
      soilWater[c] += q
    }
    const refill = Math.min((pond.capacity - water) * POND_REFILL_RATE * DT_DAY, state.drainageWater * 0.1)
    state.drainageWater -= refill
    state.ponds[pond.id] = water + refill
  }
}
