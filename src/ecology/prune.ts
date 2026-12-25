import { SPECIES } from '@/domain/species'
import { recordPruning } from './events'
import type { Grid } from './grid'
import { biomass, dropLitter } from './nutrients'
import { DIAGNOSIS_LINGER, LEAVES_AT_FULL_SIZE, PRUNE } from './params'
import type { EcoState, PlantState } from './types'

export const isPrunable = (plant: Pick<PlantState, 'species'>): boolean => SPECIES[plant.species].prunable !== false

/** ¿Se puede podar ahora? Viva, de una especie que lo admite y con algo que cortar. */
export const canPrune = (plant: PlantState): boolean => plant.alive && isPrunable(plant) && plant.size > PRUNE.above

/**
 * Recorta plantas y deja lo cortado en el suelo. Es un cuidado como regar, no una condición forzada: la racha de
 * equilibrio sigue.
 */
export function prune(state: EcoState, grid: Grid, ids: readonly string[]): void {
  let pruned = false
  for (const g of grid.plants) {
    const plant = state.plants[g.id]
    if (!plant || !ids.includes(g.id) || !canPrune(plant)) continue
    const before = plant.size
    plant.size *= PRUNE.size
    plant.spread *= PRUNE.spread
    plant.leaves = Math.floor(plant.size * LEAVES_AT_FULL_SIZE[plant.species])
    dropLitter(state, grid, g, biomass(g, before) - biomass(g, plant.size))
    recordPruning(state, plant, before)
    pruned = true
  }
  if (!pruned) return
  // Lo que la poda arregla no espera el día de cortesía: así se ve enseguida si ha bastado.
  state.diagnoses = state.diagnoses.map((d) =>
    d.kind === 'crowding' || (d.kind === 'light-low' && d.data.cause === 'plants') ? { ...d, seen: state.minutes - DIAGNOSIS_LINGER } : d)
}
