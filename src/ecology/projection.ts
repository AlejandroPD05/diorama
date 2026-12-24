import type { DioramaDesign, EnvironmentSettings } from '@/domain/types'
import { advanceEcosystem, applyEcoAction, reviewDiagnoses } from './engine'
import { type EcoEvent, type EcoHistory, type EcoState, type Diagnosis, HISTORY_KEYS, MINUTES_PER_DAY, type PlantState, STEP_MINUTES } from './types'

/** Riego periódico: `liters` cada `everyDays` días. */
export interface Watering { liters: number; everyDays: number }

export type Scenario =
  | { kind: 'stop-watering' }
  | ({ kind: 'water' } & Watering)
  | { kind: 'temperature' | 'light' | 'ventilation'; value: number }

/** Lo que se supone que pasará de aquí en adelante. */
export interface Plan {
  watering: Watering | null
  environment?: Partial<EnvironmentSettings>
}

export interface Projection {
  /** Instante del que parte y minuto hasta el que llega. */
  start: number
  end: number
  /** Muestras horarias desde la última medición real, incluida. */
  history: EcoHistory
  events: EcoEvent[]
  diagnoses: Diagnosis[]
  plants: PlantState[]
}

export const PROJECTION_DAYS = { min: 1, max: 30 } as const
/** Ventana en la que se busca la costumbre de riego e intervalo que se supone tras un único riego (días). */
const HABIT = { window: 14, single: 7 }
/** Los riegos de una misma media jornada son uno solo, dado en varias veces (min). */
const SAME_WATERING = 12 * 60

/**
 * Costumbre de riego de las dos últimas semanas; null si no se ha regado. El intervalo es la separación media, o
 * lo que se lleve sin regar si ya es más.
 */
export function wateringHabit(state: EcoState): Watering | null {
  const waterings: { minutes: number; liters: number }[] = []
  for (const e of state.events) {
    if (e.kind !== 'watering' || state.minutes - e.minutes > HABIT.window * MINUTES_PER_DAY) continue
    const last = waterings.at(-1)
    if (last && e.minutes - last.minutes < SAME_WATERING) last.liters += Number(e.data.liters)
    else waterings.push({ minutes: e.minutes, liters: Number(e.data.liters) })
  }
  const first = waterings[0]
  if (!first) return null
  const last = waterings.at(-1)!
  const spacing = waterings.length > 1 ? (last.minutes - first.minutes) / (waterings.length - 1) / MINUTES_PER_DAY : HABIT.single
  const interval = Math.max(spacing, (state.minutes - last.minutes) / MINUTES_PER_DAY)
  const everyDays = Math.max(1, Math.round(interval))
  const liters = waterings.reduce((sum, w) => sum + w.liters, 0) / waterings.length
  return { liters: (liters * everyDays) / interval, everyDays }
}

const CONDITION = { temperature: 'roomTemperature', light: 'photoperiod', ventilation: 'ventilation' } as const satisfies Record<string, keyof EnvironmentSettings>

/** El plan del escenario y el de no cambiar nada, con el que se compara. */
export function plansFor(state: EcoState, design: DioramaDesign, scenario: Scenario): { baseline: Plan; altered: Plan } {
  const watering = wateringHabit(state)
  const baseline: Plan = { watering }
  if (scenario.kind === 'stop-watering') return { baseline, altered: { watering: null } }
  if (scenario.kind === 'water') return { baseline, altered: { watering: { liters: scenario.liters, everyDays: scenario.everyDays } } }
  const setting = CONDITION[scenario.kind]
  // Preguntar por el valor que ya hay es preguntar por seguir igual.
  if (design.environment[setting] === scenario.value) return { baseline, altered: baseline }
  return { baseline, altered: { watering, environment: { [setting]: scenario.value } } }
}

/** Minutos hasta el primer riego del plan: respeta el tiempo que ya ha pasado desde el último real. */
function firstWatering(state: EcoState, { everyDays }: Watering): number {
  const last = state.events.findLast((e) => e.kind === 'watering')
  const elapsed = last ? state.minutes - last.minutes : Infinity
  return Math.max(0, everyDays * MINUTES_PER_DAY - elapsed)
}

/**
 * Avanza una copia del ecosistema con el mismo motor. No toca `state`: lo que devuelve es una hipótesis,
 * exacta solo si de verdad se hace lo que dice el plan.
 */
export function project(state: EcoState, design: DioramaDesign, plan: Plan, days: number): Projection {
  const copy = structuredClone(state)
  const future: DioramaDesign = { ...design, environment: { ...design.environment, ...plan.environment } }
  const start = state.minutes
  const end = start + days * MINUTES_PER_DAY
  const firstEvent = state.nextEventId
  if (plan.environment) reviewDiagnoses(copy, future)
  let next = plan.watering ? start + firstWatering(state, plan.watering) : Infinity
  while (copy.minutes < end) {
    if (plan.watering && copy.minutes >= next) {
      applyEcoAction(copy, future, { type: 'water', liters: plan.watering.liters })
      next += plan.watering.everyDays * MINUTES_PER_DAY
    }
    const until = Math.min(end, next)
    advanceEcosystem(copy, future, Math.max(STEP_MINUTES, until - copy.minutes))
  }
  const count = Math.min(copy.history.soil.length, days * 24 + 1)
  return {
    start, end,
    history: Object.fromEntries(HISTORY_KEYS.map((k) => [k, copy.history[k].slice(-count)])) as EcoHistory,
    events: copy.events.filter((e) => e.id >= firstEvent),
    diagnoses: copy.diagnoses,
    plants: Object.values(copy.plants),
  }
}
