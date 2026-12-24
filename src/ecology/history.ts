import { type EcoHistory, type EcoState, type EcoSummary, HISTORY_KEYS, HISTORY_CAPACITY, HISTORY_INTERVAL } from './types'
import { REMAINS_SIZE } from './params'

export const createHistory = (): EcoHistory => ({ temperature: [], humidity: [], soil: [], light: [], nutrients: [], health: [], springtails: [], isopods: [] })

const round = (v: number, digits: number) => Math.round(v * 10 ** digits) / 10 ** digits

/** Salud media de todos los ejemplares: los muertos cuentan cero mientras quedan restos visibles. Null sin plantas. */
export function overallHealth(state: EcoState): number | null {
  let sum = 0, count = 0
  for (const p of Object.values(state.plants)) {
    if (!p.alive && p.size < REMAINS_SIZE) continue
    count++
    if (p.alive) sum += p.health
  }
  return count > 0 ? sum / count : null
}

/** ¿Toca muestra en este instante? Una por hora en punto. */
export const isSampleTime = (minutes: number): boolean => minutes % HISTORY_INTERVAL === 0

/** Las muestras son contiguas y la última es la de la última hora en punto: por eso no hace falta guardar la hora. */
export function recordHistory(state: EcoState, s: EcoSummary): void {
  const { history: h } = state
  h.temperature.push(round(s.airTemperature, 2))
  h.humidity.push(round(s.airHumidity, 4))
  h.soil.push(round(s.soilMoisture, 4))
  h.light.push(round(s.light, 3))
  h.nutrients.push(round(s.nutrients, 4))
  h.springtails.push(round(s.fauna.springtails, 1))
  h.isopods.push(round(s.fauna.isopods, 1))
  const health = overallHealth(state)
  h.health.push(health === null ? null : round(health, 4))
  for (const key of HISTORY_KEYS) if (h[key].length > HISTORY_CAPACITY) h[key].splice(0, h[key].length - HISTORY_CAPACITY)
}

/** Minuto simulado de la muestra `index` contando desde la más antigua. */
export const sampleMinutes = (state: Pick<EcoState, 'minutes' | 'history'>, index: number): number =>
  (Math.floor(state.minutes / HISTORY_INTERVAL) - (state.history.soil.length - 1 - index)) * HISTORY_INTERVAL
