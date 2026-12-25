import { dislikesHumidAir, SPECIES, type Tolerance } from '@/domain/species'
import type { PlantSpeciesId } from '@/domain/types'
import type { PlantState, StressFactor } from '@/ecology/types'
import { celsius, count, decimal, percent } from './format'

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

/** Franja óptima que comparten todas las especies vivas; null si no hay ninguna que les sirva a la vez. */
export function commonBand(plants: readonly PlantState[], key: ToleranceKey): readonly [number, number] | null {
  const species = livingSpecies(plants)
  const low = Math.max(...species.map((s) => SPECIES[s][key][1]))
  const high = Math.min(...species.map((s) => SPECIES[s][key][2]))
  return species.length && low < high ? [low, high] : null
}

/** Franja óptima común a las especies vivas; si no la hay, la media de sus óptimos. */
export function optimumBand(plants: readonly PlantState[], key: ToleranceKey): readonly [number, number] | null {
  const species = livingSpecies(plants)
  if (!species.length) return null
  const mean = (edge: 1 | 2) => species.reduce((sum, s) => sum + SPECIES[s][key][edge], 0) / species.length
  return commonBand(plants, key) ?? [mean(1), mean(2)]
}

const livingSpecies = (plants: readonly PlantState[]) => [...new Set(plants.filter((p) => p.alive).map((p) => p.species))]

/** A medio camino entre lo que pide una especie y lo que la mata ya no se trata de un ajuste fino. */
export const lacks = (value: number, t: Tolerance) => value < (t[0] + t[1]) / 2
export const exceeds = (value: number, t: Tolerance) => value > (t[2] + t[3]) / 2

/** Lo que recibe una planta, o lo que recibiría en este terrario. */
export interface Conditions { light: number; soil: number; air: number; temperature: number }

export interface Need {
  key: keyof Conditions
  value: number
  /** Lo que pide la especie. Sin tope si el exceso no la daña. */
  band: readonly [number, number | null]
  state: 'low' | 'ok' | 'high'
  /** Tan lejos de lo que pide que corre peligro. */
  severe: boolean
}

/** Compara lo que hay con lo que pide una especie. */
export function needsOf(id: PlantSpeciesId, conditions: Conditions): Need[] {
  const s = SPECIES[id]
  const need = (key: keyof Conditions, t: Tolerance, capped = true): Need => {
    const value = conditions[key]
    const state = value < t[1] ? 'low' : capped && value > t[2] ? 'high' : 'ok'
    return { key, value, band: [t[1], capped ? t[2] : null], state, severe: state === 'low' ? lacks(value, t) : state === 'high' && exceeds(value, t) }
  }
  return [need('light', s.light), need('soil', s.soilMoisture), need('air', s.airHumidity, dislikesHumidAir(s)), need('temperature', s.temperature)]
}

const NEED_TEXT: Record<keyof Conditions, { name: string; low: string; high: string; format(v: number): string; bare(v: number): string }> = {
  light: { name: 'luz', low: 'escasa', high: 'fuerte', format: decimal, bare: decimal },
  soil: { name: 'suelo', low: 'seco', high: 'húmedo', format: percent, bare: (v) => count(v * 100) },
  air: { name: 'aire', low: 'seco', high: 'húmedo', format: percent, bare: (v) => count(v * 100) },
  temperature: { name: 'temperatura', low: 'baja', high: 'alta', format: celsius, bare: count },
}

/** «algo seco», «demasiado húmedo» o «bien», y las cifras que lo explican. */
export function describeNeed({ key, value, band: [low, high], state, severe }: Need): { name: string; verdict: string; figures: string } {
  const t = NEED_TEXT[key]
  return {
    name: t.name,
    verdict: state === 'ok' ? 'bien' : `${!severe ? 'algo' : state === 'low' ? 'muy' : 'demasiado'} ${t[state]}`,
    figures: `${t.format(value)}, pide ${high === null ? `${t.format(low)} o más` : `${t.bare(low)}–${key === 'temperature' ? `${count(high)}\u00a0°C` : t.format(high)}`}`,
  }
}
