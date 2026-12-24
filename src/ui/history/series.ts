import { sampleMinutes } from '@/ecology'
import { type EcoState, HISTORY_INTERVAL, type HistoryKey, MINUTES_PER_DAY } from '@/ecology/types'

export const RANGES = [
  { id: 'day', label: '24 horas', minutes: MINUTES_PER_DAY },
  { id: 'week', label: '7 días', minutes: 7 * MINUTES_PER_DAY },
  { id: 'month', label: '30 días', minutes: 30 * MINUTES_PER_DAY },
] as const
export type RangeId = (typeof RANGES)[number]['id']

const DAY = 24

export interface Point {
  /** Instante de la muestra o centro de las 24 h que resume. */
  minutes: number
  value: number | null
  low: number | null
  high: number | null
}

export interface Window {
  /** Índice de la primera muestra visible y minutos que abarca. */
  first: number
  start: number
  end: number
  /** Con más de una semana a la vista cada punto resume 24 h: media, mínimo y máximo. */
  daily: boolean
}

type Source = Pick<EcoState, 'minutes' | 'history'>

export function windowOf(state: Source, range: RangeId): Window | null {
  const count = state.history.soil.length
  if (count === 0) return null
  const span = RANGES.find((r) => r.id === range)!.minutes / HISTORY_INTERVAL
  const first = Math.max(0, count - 1 - span)
  return { first, start: sampleMinutes(state, first), end: sampleMinutes(state, count - 1), daily: count - 1 - first > 7 * DAY }
}

export function seriesOf(state: Source, key: HistoryKey, w: Window): Point[] {
  const values = state.history[key]
  if (!w.daily) {
    return values.slice(w.first).map((value, i) => ({ minutes: w.start + i * HISTORY_INTERVAL, value, low: value, high: value }))
  }
  // Tramos de 24 h contados desde ahora: uno por día natural dejaría a medias el primero y el último, y su media engañaría.
  const points: Point[] = []
  for (let to = values.length; to - DAY >= w.first; to -= DAY) {
    const list = values.slice(to - DAY, to).filter((v) => v !== null)
    const minutes = sampleMinutes(state, to - 1) - MINUTES_PER_DAY / 2
    points.unshift(list.length
      ? { minutes, value: list.reduce((a, b) => a + b, 0) / list.length, low: Math.min(...list), high: Math.max(...list) }
      : { minutes, value: null, low: null, high: null })
  }
  return points
}

export interface Scale { min: number; max: number; ticks: number[] }

/** Escala con divisiones redondas. `span` evita que una variación insignificante parezca enorme. */
export function niceScale(points: readonly Point[], span: number, floor = -Infinity, ceiling = Infinity): Scale {
  const lows = points.flatMap((p) => (p.low === null ? [] : [p.low]))
  const highs = points.flatMap((p) => (p.high === null ? [] : [p.high]))
  let low = lows.length ? Math.min(...lows) : 0
  let high = highs.length ? Math.max(...highs) : span
  if (high - low < span) {
    const middle = (low + high) / 2
    low = middle - span / 2
    high = middle + span / 2
    // Al llegar a un límite físico, el margen se va hacia el otro lado.
    if (low < floor) [low, high] = [floor, floor + span]
    else if (high > ceiling) [low, high] = [ceiling - span, ceiling]
  }
  const raw = (high - low) / 3
  const magnitude = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 5, 10].map((m) => m * magnitude).find((s) => s >= raw * 0.999)!
  const from = Math.floor(low / step + 1e-6)
  const to = Math.ceil(high / step - 1e-6)
  const ticks = Array.from({ length: to - from + 1 }, (_, i) => Number(((from + i) * step).toFixed(6)))
  return { min: ticks[0]!, max: ticks.at(-1)!, ticks }
}

/** Marcas del eje del tiempo: horas redondas en 24 h, comienzos de día en el resto. */
export function timeTicks(w: Window): { minutes: number; kind: 'hour' | 'day' }[] {
  const span = w.end - w.start
  const daily = span > 2 * MINUTES_PER_DAY
  const every = daily ? MINUTES_PER_DAY * Math.max(1, Math.ceil(span / MINUTES_PER_DAY / 5)) : span > MINUTES_PER_DAY ? 720 : span > 720 ? 360 : span > 480 ? 240 : span > 240 ? 120 : 60
  const ticks: { minutes: number; kind: 'hour' | 'day' }[] = []
  for (let t = Math.ceil(w.start / every) * every; t <= w.end; t += every) ticks.push({ minutes: t, kind: daily ? 'day' : 'hour' })
  return ticks
}

export const nearest = (points: readonly Point[], minutes: number): number => {
  let best = 0
  points.forEach((p, i) => {
    if (Math.abs(p.minutes - minutes) < Math.abs(points[best]!.minutes - minutes)) best = i
  })
  return best
}
