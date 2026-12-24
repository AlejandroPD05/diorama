import { clamp01 } from '@/core/math'
import { overallHealth } from './history'
import type { EcoState, HistoryKey } from './types'

const DAY = 24
/** Variación de un día para otro que se considera inestabilidad total, por magnitud. */
export const DRIFT_SCALE: Partial<Record<HistoryKey, number>> = { temperature: 6, humidity: 0.2, soil: 0.12, nutrients: 0.12, health: 0.1 }
/** Cambio de salud que cuenta como mejora o empeoramiento. */
const TREND_MARGIN = 0.02

export interface Assessment {
  /** 0–1; null si no hay plantas. */
  health: number | null
  /** 0–1; null hasta reunir dos días de datos. */
  stability: number | null
  /** Magnitud que más ha cambiado de ayer a hoy. */
  drifting: HistoryKey | null
  /** Cambio de la salud media frente a hace `days` días; null sin datos suficientes. */
  trend: { change: number; direction: 'up' | 'steady' | 'down'; days: number } | null
}

const meanOf = (values: readonly (number | null)[]): number | null => {
  const valid = values.filter((v) => v !== null)
  return valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : null
}

/** Estado general a partir de las plantas y del historial. Fórmulas en docs/ECOLOGICAL_MODEL.md, §8. */
export function assess(state: EcoState): Assessment {
  const { history } = state
  const samples = history.soil.length
  let stability: number | null = null
  let drifting: HistoryKey | null = null
  if (samples >= 2 * DAY) {
    let worst = 0
    for (const [key, scale] of Object.entries(DRIFT_SCALE) as [HistoryKey, number][]) {
      // Medias de 24 h: el ciclo de día y noche no cuenta como inestabilidad.
      const today = meanOf(history[key].slice(-DAY))
      const yesterday = meanOf(history[key].slice(-2 * DAY, -DAY))
      if (today === null || yesterday === null) continue
      const drift = Math.abs(today - yesterday) / scale
      if (drift > worst) {
        worst = drift
        drifting = key
      }
    }
    stability = 1 - clamp01(worst)
  }

  const health = overallHealth(state)
  // La muestra más antigua de la semana que ya tenga plantas.
  let lag = Math.min(7 * DAY, samples - 1)
  while (lag >= DAY && history.health.at(-1 - lag) === null) lag--
  const before = lag >= DAY ? history.health.at(-1 - lag) : null
  let trend: Assessment['trend'] = null
  if (health !== null && before != null) {
    const change = health - before
    trend = { change, direction: change > TREND_MARGIN ? 'up' : change < -TREND_MARGIN ? 'down' : 'steady', days: Math.round(lag / DAY) }
  }
  return { health, stability, drifting, trend }
}
