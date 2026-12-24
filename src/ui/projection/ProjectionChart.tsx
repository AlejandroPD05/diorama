import type { ProjectionResult } from '@/state/projection'
import type { Metric } from '../history/metrics'
import { BOTTOM, HEIGHT, linePath, Plot, TOP } from '../history/Plot'
import { nearest, type Point } from '../history/series'
import { compareSeries } from './outcome'

const at = (points: Point[], focus: number | null) => points[focus === null ? points.length - 1 : nearest(points, focus)]

/** Lo medido, en línea continua; lo que solo está calculado, a trazos y sobre fondo distinto. */
export function ProjectionChart({ metric, result, focus, onFocus }: { metric: Metric; result: ProjectionResult; focus: number | null; onFocus: (minutes: number | null) => void }) {
  const { window: w, measured, baseline, altered, now } = compareSeries(result, metric.key)
  const past = focus !== null && focus <= now && measured.length > 0
  const read = (p?: Point) => (!p || p.value === null ? '—' : metric.format(p.value))
  const base = at(past ? measured : baseline, focus)
  const alt = at(altered, focus)
  return (
    <Plot metric={metric} points={[...measured, ...baseline, ...altered]} window={w} onFocus={onFocus} readout={
      past ? <>{read(base)} <span className="text-[14px] font-normal text-muted">medido</span></>
        : result.same ? read(base)
          : <span className="flex items-baseline gap-2">{read(alt)}<span className="text-[14px] font-normal text-muted">frente a {read(base)}</span></span>
    }>
      {(axes) => (
        <>
          <rect x={axes.x(now)} y={TOP} width={axes.x(w.end) - axes.x(now)} height={HEIGHT - TOP - BOTTOM} className="fill-hypothesis opacity-8" />
          <path d={`M${axes.x(now)} ${TOP}V${HEIGHT - BOTTOM}`} className="stroke-muted" strokeWidth="1" />
          <path data-series="measured" d={linePath(measured, axes)} className="fill-none stroke-forest" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          <path data-series="baseline" d={linePath(baseline, axes)} className="fill-none stroke-forest" strokeWidth="2" strokeDasharray="2 4" strokeLinecap="round" />
          {!result.same && <path data-series="altered" d={linePath(altered, axes)} className="fill-none stroke-hypothesis" strokeWidth="2" strokeDasharray="7 4" />}
          {focus !== null && base && <path d={`M${axes.x(base.minutes)} ${TOP}V${HEIGHT - BOTTOM}`} className="stroke-ink" strokeWidth="1" />}
          {base && base.value !== null && <circle cx={axes.x(base.minutes)} cy={axes.y(base.value)} r="3.5" className="fill-forest stroke-paper" strokeWidth="2" />}
          {!past && !result.same && alt && alt.value !== null && <circle cx={axes.x(alt.minutes)} cy={axes.y(alt.value)} r="3.5" className="fill-hypothesis stroke-paper" strokeWidth="2" />}
        </>
      )}
    </Plot>
  )
}
