import { MINUTES_PER_DAY } from '@/ecology/types'
import type { Magnitude, Reading } from '@/domain/calibration'
import type { CalibrationResult, Curve } from '@/ecology/calibration'
import { METRICS } from '../history/metrics'
import { linePath, Plot } from '../history/Plot'
import type { Point } from '../history/series'
import { formatMagnitude } from './text'

interface Props {
  magnitude: Magnitude
  result: CalibrationResult
  readings: readonly Reading[]
  focus: number | null
  onFocus: (minutes: number | null) => void
}

const point = (minutes: number, value: number): Point => ({ minutes, value, low: value, high: value })

/** Lo medido frente a lo que calcula el modelo, antes y después del ajuste. El día 1 es el de la primera lectura. */
export function CalibrationChart({ magnitude, result: { curves }, readings, focus, onFocus }: Props) {
  const from = curves.after.minutes[0]!
  const origin = Math.floor(from / MINUTES_PER_DAY) * MINUTES_PER_DAY
  const line = (c: Curve) => c[magnitude].map((v, i) => point(c.minutes[i]! - origin, v))
  const before = line(curves.before), after = line(curves.after)
  const measured = readings.flatMap((r) => (r[magnitude] === null || r.minutes < from ? [] : [point(r.minutes - origin, r[magnitude])]))
  if (!measured.length) return null
  const near = (list: Point[], at: number) => list.reduce((a, b) => (Math.abs(b.minutes - at) < Math.abs(a.minutes - at) ? b : a))
  const at = focus === null ? measured.at(-1)! : near(measured, focus)
  const format = formatMagnitude[magnitude]
  const w = { first: 0, start: after[0]!.minutes, end: Math.max(after.at(-1)!.minutes, measured.at(-1)!.minutes), daily: false }
  return (
    <Plot metric={METRICS.find((m) => m.key === magnitude)!} points={[...measured, ...before, ...after]} window={w} onFocus={onFocus}
      readout={<>{format(at.value!)} <span className="text-[14px] font-normal text-muted">modelo ajustado {format(near(after, at.minutes).value!)}</span></>}>
      {(axes) => (
        <>
          <path d={linePath(before, axes)} className="fill-none stroke-muted" strokeWidth="1.5" strokeDasharray="2 4" strokeLinecap="round" />
          <path d={linePath(after, axes)} className="fill-none stroke-forest" strokeWidth="2" strokeLinejoin="round" />
          {measured.map((p) => <circle key={p.minutes} cx={axes.x(p.minutes)} cy={axes.y(p.value!)} r={p === at ? 4.5 : 2.5} className="fill-ink stroke-paper" strokeWidth="1" />)}
        </>
      )}
    </Plot>
  )
}
