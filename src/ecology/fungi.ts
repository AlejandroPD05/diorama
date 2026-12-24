import { clamp01, smoothstep } from '@/core/math'
import { createRng } from '@/core/rng'
import { FAUNA, FAUNA_IDS } from '@/domain/fauna'
import { recordFungus } from './events'
import { faunaShare } from './fauna'
import { cellAt, type Grid, isBuried, saturation } from './grid'
import {
  BODY_FADE, BODY_GROWTH, BODY_LIFE_DAYS, BODY_LIFE_VARIATION, DT_DAY, FRUITING_BIOMASS, FRUITING_FADE, FRUITING_RATE, FUNGI_DEATH,
  FUNGI_GROWTH, FUNGI_LIGHT, FUNGI_MOISTURE, FUNGI_ORGANIC, FUNGI_SPORES, FUNGI_TEMPERATURE, MAX_BODIES_PER_CELL, MAX_FUNGUS_BODIES,
} from './params'
import { type EcoState, type FungusBody, GRID_SIZE } from './types'

/** Idoneidad 0–1 de una celda. Es un producto: si falta agua, materia orgánica o temperatura no hay hongos. */
export function fungalSuitability(state: EcoState, grid: Grid, c: number): number {
  const { cells } = state
  const t = cells.temperature[c]
  return smoothstep(FUNGI_MOISTURE[0], FUNGI_MOISTURE[1], saturation(cells.soilWater[c], grid.capacity[c]))
    * smoothstep(FUNGI_ORGANIC[0], FUNGI_ORGANIC[1], cells.organic[c] / grid.cellArea)
    * smoothstep(FUNGI_TEMPERATURE[0], FUNGI_TEMPERATURE[1], t) * (1 - smoothstep(FUNGI_TEMPERATURE[2], FUNGI_TEMPERATURE[3], t))
    * (1 - smoothstep(FUNGI_LIGHT[0], FUNGI_LIGHT[1], cells.light[c]))
    * (1 - grid.pondCover[c])
}

const bodyLife = (seed: number) => BODY_LIFE_DAYS + (seed % 1000) / 1000 * BODY_LIFE_VARIATION

export function updateFungi(state: EcoState, grid: Grid): void {
  const { cells } = state
  let hazard = 0
  for (const c of grid.active) {
    const f = cells.fungi[c]
    const suitable = fungalSuitability(state, grid, c)
    const change = FUNGI_GROWTH * suitable * f * (1 - f) + FUNGI_SPORES * suitable - FUNGI_DEATH * (1 - suitable) * f
    let grazed = 0
    for (const id of FAUNA_IDS) grazed += FAUNA[id].grazing * faunaShare(state, grid, id, c) * f
    const next = clamp01(f + (change - grazed) * DT_DAY)
    cells.fungi[c] = next
    if (next > FRUITING_BIOMASS) hazard += next
  }
  growBodies(state, grid)
  if (hazard > 0 && state.fungi.length < MAX_FUNGUS_BODIES) fruit(state, grid, hazard)
}

function growBodies(state: EcoState, grid: Grid): void {
  let removed = false
  for (const body of state.fungi) {
    body.ageDays += DT_DAY
    const f = state.cells.fungi[cellAt(grid, body.x, body.z)]
    const thriving = f > FRUITING_FADE && body.ageDays < bodyLife(body.seed)
    body.size = thriving
      ? body.size + BODY_GROWTH * f * (1 - body.size) * DT_DAY
      : Math.max(0, body.size - BODY_FADE * DT_DAY)
    if (body.size === 0) removed = true
  }
  if (removed) state.fungi = state.fungi.filter((b) => b.size > 0)
}

/** Junto al cristal el desplazamiento dentro de la celda siempre va hacia el centro. */
const inward = (offset: number, position: number, rim: number) => (rim ? -Math.sign(position) * Math.abs(offset) : offset)

/** Una tirada por paso con la probabilidad total; la celda se elige en proporción a su biomasa. */
function fruit(state: EcoState, grid: Grid, hazard: number): void {
  const { cells } = state
  const probability = hazard * FRUITING_RATE * DT_DAY
  const rng = createRng(state.rng)
  const roll = rng.next()
  if (roll < probability) {
    const { bodies } = grid.scratch
    bodies.fill(0)
    for (const b of state.fungi) bodies[cellAt(grid, b.x, b.z)]++
    let remaining = (roll / probability) * hazard
    for (const c of grid.active) {
      if (cells.fungi[c] <= FRUITING_BIOMASS) continue
      remaining -= cells.fungi[c]
      if (remaining >= 0) continue
      if (bodies[c] < MAX_BODIES_PER_CELL) {
        const seed = rng.int(1, 1e9)
        const x = grid.x[c] + inward(rng.range(-0.45, 0.45), grid.x[c], grid.rim[c]) * grid.cellSize
        const z = grid.z[c] + inward(rng.range(-0.45, 0.45), grid.z[c], grid.rim[c]) * grid.cellSize
        if (isBuried(grid, x, z)) break
        const body: FungusBody = { id: `fungus-${state.minutes}-${Math.floor(c / GRID_SIZE)}-${c % GRID_SIZE}`, x, z, size: 0.05, ageDays: 0, seed }
        state.fungi.push(body)
        recordFungus(state, body, c, grid)
      }
      break
    }
  }
  state.rng = rng.state()
}
