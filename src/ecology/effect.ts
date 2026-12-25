import type { DioramaDesign } from '@/domain/types'
import { gridFor } from './grid'
import { biomass, dropLitter } from './nutrients'
import type { EcoEvent, EcoState, FungusBody, PlantState } from './types'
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
  /** Podas que la edición anotó en el registro, y las que quitó de él al deshacerlas. */
  prunings: { noted: EcoEvent[]; withdrawn: EcoEvent[] }
  /** Cómo eran las plantas que la edición cambió de tamaño, podó o sustituyó por otras. */
  replacedPlants: { before: PlantState; /** Tamaño con el que quedaron. */ size: number; kind: 'resized' | 'pruned' | 'renewed' }[]
}

function readStores(s: EcoState): StoreEffect {
  const cells = Object.fromEntries(FIELDS.map((f) => [f, [...s.cells[f]]])) as Record<Field, number[]>
  return {
    cells, ponds: { ...s.ponds }, vapor: s.air.vapor, glassWater: s.glassWater, drainageWater: s.drainageWater,
    input: s.ledger.input, lost: s.ledger.lost, removedFungi: [...s.fungi],
    prunings: { noted: s.events.filter((e) => e.kind === 'pruning'), withdrawn: [] },
    replacedPlants: Object.values(s.plants).map((p) => ({ before: { ...p }, size: p.size, kind: 'resized' })),
  }
}

/** a + sign · b, sin tocar los hongos. */
function combine(a: StoreEffect, b: StoreEffect, sign: 1 | -1): StoreEffect {
  const ponds: Record<string, number> = {}
  for (const id of new Set([...Object.keys(a.ponds), ...Object.keys(b.ponds)])) ponds[id] = (a.ponds[id] ?? 0) + sign * (b.ponds[id] ?? 0)
  return {
    cells: Object.fromEntries(FIELDS.map((f) => [f, a.cells[f].map((v, c) => v + sign * b.cells[f][c]!)])) as Record<Field, number[]>,
    ponds, vapor: a.vapor + sign * b.vapor, glassWater: a.glassWater + sign * b.glassWater, drainageWater: a.drainageWater + sign * b.drainageWater,
    input: a.input + sign * b.input, lost: a.lost + sign * b.lost, removedFungi: [], prunings: { noted: [], withdrawn: [] }, replacedPlants: [],
  }
}

/** Ejecuta una edición y devuelve su efecto sobre los depósitos. */
export function measureEffect(state: EcoState, edit: () => void): StoreEffect {
  const before = readStores(state)
  edit()
  const left = new Set(state.fungi.map((f) => f.id))
  const after = readStores(state)
  const missingIn = (a: readonly EcoEvent[], b: readonly EcoEvent[]) => b.filter((e) => !a.some((x) => x.id === e.id))
  const prunings = { noted: missingIn(before.prunings.noted, after.prunings.noted), withdrawn: missingIn(after.prunings.noted, before.prunings.noted) }
  const pruned = new Set([...prunings.noted, ...prunings.withdrawn].map((e) => e.elementId))
  return {
    ...combine(after, before, -1),
    prunings,
    removedFungi: before.removedFungi.filter((f) => !left.has(f.id)),
    replacedPlants: before.replacedPlants.flatMap(({ before: p }) => {
      const now = state.plants[p.id]
      if (!now || (now.size === p.size && now.alive === p.alive)) return []
      return [{ before: p, size: now.size, kind: now.alive !== p.alive ? 'renewed' as const : pruned.has(p.id) ? 'pruned' as const : 'resized' as const }]
    }),
  }
}

export const addEffects = (a: StoreEffect, b: StoreEffect): StoreEffect => ({ ...combine(a, b, 1), removedFungi: [...a.removedFungi, ...b.removedFungi],
  prunings: { noted: [...a.prunings.noted, ...b.prunings.noted], withdrawn: [...a.prunings.withdrawn, ...b.prunings.withdrawn] },
  // De un cambio continuo cuenta cómo era la planta al empezar.
  replacedPlants: [...a.replacedPlants.map((p) => ({ ...p, size: b.replacedPlants.find((q) => q.before.id === p.before.id)?.size ?? p.size })), ...b.replacedPlants.filter((p) => !a.replacedPlants.some((q) => q.before.id === p.before.id))],
})

/** Retira de los depósitos el efecto de una edición. Después hay que reconciliar con el diseño recuperado. */
export function reverseEffect(state: EcoState, design: DioramaDesign, effect: StoreEffect): void {
  const grid = gridFor(design)
  const balance = () => state.ledger.input - state.ledger.lost - totalWater(state)
  const owed = balance()
  // Una planta podada que ha muerto después se queda como está: lo cortado sigue en el suelo y su poda, en el registro.
  const settled = effect.replacedPlants.filter((p) => p.kind === 'pruned' && state.plants[p.before.id]?.alive === false)
  for (const { before, size } of settled) {
    const g = grid.plants.find((p) => p.id === before.id)
    if (g) dropLitter(state, grid, g, biomass(g, before.size) - biomass(g, size))
  }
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
  const pending = (e: EcoEvent) => !settled.some((p) => p.before.id === e.elementId)
  const [noted, withdrawn] = [effect.prunings.noted.filter(pending), effect.prunings.withdrawn.filter(pending)]
  if (noted.length || withdrawn.length) {
    // El registro no debe contar una poda que ya no existe. Rehacerla la devuelve a su sitio.
    const kept = state.events.filter((e) => !noted.some((x) => x.id === e.id) && !withdrawn.some((x) => x.id === e.id))
    state.events = [...kept, ...withdrawn].sort((a, b) => a.id - b.id)
  }
  for (const { before: p, kind } of effect.replacedPlants) {
    const now = state.plants[p.id]
    // Si solo cambió de tamaño, lo que le haya pasado después es suyo: ni recupera la salud ni resucita.
    if (!now || (kind !== 'renewed' && !now.alive)) continue
    state.plants[p.id] = kind === 'renewed' ? { ...p } : { ...now, size: p.size, leaves: p.leaves, ...(kind === 'pruned' ? { spread: p.spread } : {}) }
    // Podar y replantar son cuidados y no rompen la racha: deshacerlos, tampoco.
    if (kind === 'resized') state.balance.hours = 0
  }
  // Si parte de lo añadido ya se había gastado, no se puede retirar: la diferencia se anota en el balance.
  const excess = balance() - owed
  if (excess > 0) state.ledger.lost += excess
  else state.ledger.input -= excess
}
