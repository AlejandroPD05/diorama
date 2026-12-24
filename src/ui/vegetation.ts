import { SPECIES } from '@/domain/species'
import type { PlantSpeciesId } from '@/domain/types'
import type { PlantState, StressFactor } from '@/ecology/types'

export interface SpeciesRow {
  id: PlantSpeciesId
  alive: number
  dead: number
  health: number
  size: number
  /** Factor limitante del ejemplar más estresado, si el estrés es apreciable. */
  limiting: StressFactor | null
}

const NOTABLE_STRESS = 0.3

export function groupBySpecies(plants: readonly PlantState[]): SpeciesRow[] {
  const groups = new Map<PlantSpeciesId, PlantState[]>()
  for (const p of plants) groups.set(p.species, [...(groups.get(p.species) ?? []), p])
  return [...groups].map(([id, list]) => {
    const alive = list.filter((p) => p.alive)
    const mean = (f: (p: PlantState) => number) => (alive.length ? alive.reduce((s, p) => s + f(p), 0) / alive.length : 0)
    const worst = alive.reduce<PlantState | null>((w, p) => (!w || p.stress > w.stress ? p : w), null)
    return {
      id, alive: alive.length, dead: list.length - alive.length, health: mean((p) => p.health), size: mean((p) => p.size),
      limiting: worst && worst.stress >= NOTABLE_STRESS ? worst.limiting : null,
    }
  })
}

type ToleranceKey = 'soilMoisture' | 'airHumidity' | 'temperature'

/** Franja óptima común a las especies vivas; si no la hay, la media de sus óptimos. */
export function optimumBand(plants: readonly PlantState[], key: ToleranceKey): readonly [number, number] | null {
  const species = [...new Set(plants.filter((p) => p.alive).map((p) => p.species))]
  if (!species.length) return null
  const lows = species.map((s) => SPECIES[s][key][1])
  const highs = species.map((s) => SPECIES[s][key][2])
  const low = Math.max(...lows)
  const high = Math.min(...highs)
  if (low < high) return [low, high]
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length
  return [mean(lows), mean(highs)]
}
