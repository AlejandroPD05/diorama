import { clamp01 } from '@/core/math'

interface Props {
  label: string
  value: number
  display: string
  min?: number
  max?: number
  /** Intervalo que piden las plantas presentes. */
  band?: readonly [number, number] | null
  /** El modelo no castiga pasarse de humedad en el aire: ahí rebasar la franja no es un aviso. */
  warnAbove?: boolean
}

export function Instrument({ label, value, display, min = 0, max = 1, band, warnAbove = true }: Props) {
  const at = (v: number) => clamp01((v - min) / (max - min)) * 100
  const outside = band && (value < band[0] || (warnAbove && value > band[1]))
  return (
    <div role="group" aria-label={label}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-muted">{label}</span>
        <span className={`tabular text-[17px] font-bold ${outside ? 'text-clay' : ''}`}>
          {display}
          {outside && <span className="sr-only">, fuera de lo que piden las plantas</span>}
        </span>
      </div>
      <div className="ruler mt-1" aria-hidden="true">
        {band && <div className="ruler-band" style={{ left: `${at(band[0])}%`, width: `${at(band[1]) - at(band[0])}%` }} />}
        <div className="ruler-needle" style={{ left: `${at(value)}%` }} />
      </div>
    </div>
  )
}
