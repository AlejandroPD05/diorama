import type { Projection } from '@/ecology/projection'
import type { EcoEvent, EcoEventKind, EcoHistory, HistoryKey } from '@/ecology/types'
import type { ProjectionResult } from '@/state/projection'
import { seriesOf, type Point, type Window } from '../history/series'

export interface Future {
  /** Salud media prevista al final; null sin plantas. */
  health: number | null
  soil: number
  deaths: { id: string; minutes: number }[]
}

export const futureOf = (p: Projection): Future => ({
  health: p.history.health.at(-1) ?? null,
  soil: p.history.soil.at(-1) ?? 0,
  deaths: p.events.filter((e) => e.kind === 'death').map((e) => ({ id: e.elementId ?? '', minutes: e.minutes })),
})

/** Primer momento en que la salud prevista se aparta de la de no cambiar nada; null si no llega a hacerlo. */
export function divergence(a: Projection, b: Projection, margin = 0.03): number | null {
  const i = a.history.health.findIndex((v, k) => v !== null && Math.abs(v - (b.history.health[k] ?? v)) >= margin)
  return i < 0 ? null : Math.floor(a.start / 60) * 60 + i * 60
}

export interface EventGroup { first: EcoEvent; count: number; until: number }

const NOTABLE: readonly EcoEventKind[] = ['death', 'deterioration', 'environment', 'fungi', 'decomposition', 'fauna']

/** Sucesos reseñables sin repetir: ocho musgos que empeoran son una línea con su plazo. */
export function groupEvents(events: readonly EcoEvent[]): EventGroup[] {
  const groups = new Map<string, EventGroup>()
  for (const e of events) {
    if (!NOTABLE.includes(e.kind)) continue
    const key = [e.kind, e.data.species, e.data.metric, e.data.level, e.data.stage, e.data.fauna].join()
    const group = groups.get(key)
    if (group) {
      group.count++
      group.until = e.minutes
    } else groups.set(key, { first: e, count: 1, until: e.minutes })
  }
  return [...groups.values()]
}

const PAST_DAYS = 7
/** A partir de estos días a la vista cada punto resume 24 h. */
const DAILY_FROM = 7

/** ¿Resumen las gráficas de este resultado 24 h en cada punto? */
export const isDaily = (result: ProjectionResult) => compareSeries(result, 'soil').window.daily

export interface Comparison { window: Window; measured: Point[]; baseline: Point[]; altered: Point[]; now: number }

/** Las mediciones previas y los dos futuros sobre un mismo eje. El tramo previsto arranca en la última medición. */
export function compareSeries({ measured, baseline, altered, days }: ProjectionResult, key: HistoryKey): Comparison {
  const past = Math.min(PAST_DAYS, days) * 24
  const available = Math.max(0, measured.soil.length - 1)
  const daily = Math.min(past, available) / 24 + days > DAILY_FROM
  // Con medias de 24 h el corte entre medido y previsto debe caer entre dos tramos completos.
  const shown = daily ? Math.floor(Math.min(past, available) / 24) * 24 : Math.min(past, available)
  const now = Math.floor(baseline.start / 60) * 60
  const end = now + days * 1440
  const window: Window = { first: daily ? 1 : 0, start: now - shown * 60, end, daily }
  const joined = (p: Projection) => {
    const history = Object.fromEntries((Object.keys(measured) as HistoryKey[]).map((k) => [k, [...measured[k].slice(measured[k].length - 1 - shown), ...p.history[k].slice(1)]])) as unknown as EcoHistory
    return seriesOf({ minutes: p.end, history }, key, window)
  }
  const base = joined(baseline)
  const before = base.filter((p) => p.minutes <= now)
  const after = (points: Point[]) => [...before.slice(-1), ...points.filter((p) => p.minutes > now)]
  return { window, measured: before, baseline: after(base), altered: after(joined(altered)), now }
}

