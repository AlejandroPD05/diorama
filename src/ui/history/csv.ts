import type { EcoState, PlantState } from '@/ecology/types'
import { MINUTES_PER_DAY } from '@/ecology/types'
import { clockTime, dayNumber } from '../format'
import { describeEvent } from './events'
import { type Metric, metricsFor } from './metrics'
import { seriesOf, type Window } from './series'

/** Unidad y factor con los que se escribe cada magnitud, los mismos que se leen en las gráficas. */
const COLUMN: Record<Metric['key'], { unit: string; by: number; digits: number }> = {
  temperature: { unit: '°C', by: 1, digits: 1 }, humidity: { unit: '%', by: 100, digits: 1 }, soil: { unit: '%', by: 100, digits: 1 }, light: { unit: '0–1', by: 1, digits: 3 },
  nutrients: { unit: '%', by: 100, digits: 1 }, health: { unit: '%', by: 100, digits: 1 }, springtails: { unit: 'individuos', by: 1, digits: 0 }, isopods: { unit: 'individuos', by: 1, digits: 0 },
}

const quote = (s: string) => (/[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)

/** Las mediciones que se están viendo, una fila por punto de la gráfica, con los sucesos de cada tramo. */
export function historyCsv(state: EcoState, w: Window, plants: readonly PlantState[]): string {
  const metrics = metricsFor(state.history)
  const columns = metrics.map((m) => seriesOf(state, m.key, w))
  const half = w.daily ? MINUTES_PER_DAY / 2 : 0
  const header = [w.daily ? 'día (media de 24 h hasta)' : 'día', 'hora', ...metrics.map((m) => `${m.label.toLowerCase()} (${COLUMN[m.key].unit})`), 'sucesos']
  let since = w.daily ? w.start : w.start - 60
  const rows = columns[0]!.map((p, i) => {
    const until = p.minutes + half
    const events = state.events.filter((e) => e.minutes > since && e.minutes <= until).map((e) => describeEvent(e, plants).title)
    since = until
    return [String(dayNumber(until)), clockTime(until), ...metrics.map((m, k) => {
      const v = columns[k]![i]!.value
      const { by, digits } = COLUMN[m.key]
      return v === null ? '' : (v * by).toFixed(digits).replace('.', ',')
    }), quote(events.join(', '))].join(';')
  })
  return `\uFEFF${[header.join(';'), ...rows].join('\r\n')}`
}
