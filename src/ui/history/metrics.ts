import type { EcoHistory, HistoryKey } from '@/ecology/types'
import { celsius, count, decimal, percent } from '../format'

export interface Metric {
  key: HistoryKey
  label: string
  format: (v: number) => string
  tick: (v: number) => string
  /** Variación mínima que abarca el eje. */
  span: number
  ceiling?: number
  /** Solo se muestra si ha habido alguna: una gráfica a cero no dice nada. */
  optional?: boolean
}

const degrees = (v: number) => `${Number(v.toFixed(1)).toLocaleString('es-ES')}°`
const plain = (v: number) => Number(v.toFixed(2)).toLocaleString('es-ES')
const whole = (v: number) => `${Number((v * 100).toFixed(1)).toLocaleString('es-ES')}\u00a0%`

export const METRICS: readonly Metric[] = [
  { key: 'temperature', label: 'Temperatura', format: celsius, tick: degrees, span: 6 },
  { key: 'humidity', label: 'Humedad del aire', format: percent, tick: whole, span: 0.3, ceiling: 1 },
  { key: 'soil', label: 'Humedad del sustrato', format: percent, tick: whole, span: 0.3 },
  { key: 'light', label: 'Luz en el suelo', format: decimal, tick: plain, span: 0.3 },
  { key: 'nutrients', label: 'Nutrientes', format: percent, tick: whole, span: 0.3 },
  { key: 'health', label: 'Salud de las plantas', format: percent, tick: whole, span: 0.3, ceiling: 1 },
  { key: 'springtails', label: 'Colémbolos', format: count, tick: count, span: 20, optional: true },
  { key: 'isopods', label: 'Cochinillas', format: count, tick: count, span: 10, optional: true },
]

/** Las magnitudes que tienen algo que contar en estas mediciones. */
export const metricsFor = (...histories: readonly EcoHistory[]): readonly Metric[] =>
  METRICS.filter((m) => !m.optional || histories.some((h) => h[m.key].some((v) => v !== null && v > 0)))
