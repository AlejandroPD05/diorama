import type { DioramaDesign } from '@/domain/types'
import { gridFor } from './grid'
import type { EcoState, FungusBody, PlantState } from './types'
import { totalWater } from './water'

const FIELDS = ['soilWater', 'nutrients', 'organic', 'fungi', 'temperature', 'springtails', 'isopods'] as const
type Field = (typeof FIELDS)[number]

/**
 * Lo que una edición ha añadido o quitado de los depósitos. Se guarda la diferencia y no una copia: así se
 * puede deshacer aunque el tiempo haya seguido corriendo, sin rebobinar lo que el ecosistema ha hecho después.
 */
export interface StoreEffect {
  cells: Record<Field, number[]>
  ponds: Record<string, number>
  vapor: number
  glassWater: number
  drainageWater: number
  input: number
  lost: number
  /** Hongos que la edición enterró o dejó fuera. */
  removedFungi: FungusBody[]
  /** Cómo eran las plantas que la edición cambió de tamaño o, con `renewed`, sustituyó por otras. */
  replacedPlants: { before: PlantState; renewed: boolean }[]
}

function readStores(s: EcoState): StoreEffect {
  const cells = Object.fromEntries(FIELDS.map((f) => [f, [...s.cells[f]]])) as Record<Field, number[]>
  return {
    cells, ponds: { ...s.ponds }, vapor: s.air.vapor, glassWater: s.glassWater, drainageWater: s.drainageWater,
    input: s.ledger.input, lost: s.ledger.lost, removedFungi: [...s.fungi],
    replacedPlants: Object.values(s.plants).map((p) => ({ before: { ...p }, renewed: false })),
  }
}

/** a + sign · b, sin tocar los hongos. */
function combine(a: StoreEffect, b: StoreEffect, sign: 1 | -1): StoreEffect {
  const ponds: Record<string, number> = {}
  for (const id of new Set([...Object.keys(a.ponds), ...Object.keys(b.ponds)])) ponds[id] = (a.ponds[id] ?? 0) + sign * (b.ponds[id] ?? 0)
  return {
    cells: Object.fromEntries(FIELDS.map((f) => [f, a.cells[f].map((v, c) => v + sign * b.cells[f][c]!)])) as Record<Field, number[]>,
    ponds, vapor: a.vapor + sign * b.vapor, glassWater: a.glassWater + sign * b.glassWater, drainageWater: a.drainageWater + sign * b.drainageWater,
    input: a.input + sign * b.input, lost: a.lost + sign * b.lost, removedFungi: [], replacedPlants: [],
  }
}

/** Ejecuta una edición y devuelve su efecto sobre los depósitos. */
export function measureEffect(state: EcoState, edit: () => void): StoreEffect {
  const before = readStores(state)
  edit()
  const left = new Set(state.fungi.map((f) => f.id))
  return {
    ...combine(readStores(state), before, -1),
    removedFungi: before.removedFungi.filter((f) => !left.has(f.id)),
    replacedPlants: before.replacedPlants.flatMap(({ before: p }) => {
      const now = state.plants[p.id]
      return now && (now.size !== p.size || now.alive !== p.alive) ? [{ before: p, renewed: now.alive !== p.alive }] : []
    }),
  }
}

export const addEffects = (a: StoreEffect, b: StoreEffect): StoreEffect => ({ ...combine(a, b, 1), removedFungi: [...a.removedFungi, ...b.removedFungi],
  // De un cambio continuo cuenta cómo era la planta al empezar.
  replacedPlants: [...a.replacedPlants, ...b.replacedPlants.filter((p) => !a.replacedPlants.some((q) => q.before.id === p.before.id))],
})

/** Retira de los depósitos el efecto de una edición. Después hay que reconciliar con el diseño recuperado. */
export function reverseEffect(state: EcoState, design: DioramaDesign, effect: StoreEffect): void {
  const grid = gridFor(design)
  const balance = () => state.ledger.input - state.ledger.lost - totalWater(state)
  const owed = balance()
  const { cells } = state
  for (const f of FIELDS) {
    for (let c = 0; c < cells[f].length; c++) {
      const value = cells[f][c]! - effect.cells[f][c]!
      cells[f][c] = f === 'temperature' ? value : Math.max(0, value)
    }
  }
  // El sustrato que vuelve ya trae lo suyo: la reconciliación no debe tratarlo como recién añadido.
  for (const c of grid.active) {
    cells.active[c] = 1
    cells.soilCapacity[c] = grid.capacity[c]!
  }
  for (const [id, liters] of Object.entries(effect.ponds)) {
    if (liters !== 0) state.ponds[id] = Math.max(0, (state.ponds[id] ?? 0) - liters)
  }
  state.air.vapor = Math.max(0, state.air.vapor - effect.vapor)
  state.glassWater = Math.max(0, state.glassWater - effect.glassWater)
  state.drainageWater = Math.max(0, state.drainageWater - effect.drainageWater)
  state.ledger.input -= effect.input
  state.ledger.lost -= effect.lost
  const present = new Set(state.fungi.map((f) => f.id))
  state.fungi.push(...effect.removedFungi.filter((f) => !present.has(f.id)))
  for (const { before: p, renewed } of effect.replacedPlants) {
    const now = state.plants[p.id]
    // Si solo cambió de tamaño, lo que le haya pasado después es suyo: ni recupera la salud ni resucita.
    if (!now || (!renewed && !now.alive)) continue
    state.plants[p.id] = renewed ? { ...p } : { ...now, size: p.size, leaves: p.leaves }
    state.balance.hours = 0
  }
  // Si parte de lo añadido ya se había gastado, no se puede retirar: la diferencia se anota en el balance.
  const excess = balance() - owed
  if (excess > 0) state.ledger.lost += excess
  else state.ledger.input -= excess
}
