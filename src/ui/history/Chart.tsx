import type { EcoState } from '@/ecology/types'
import type { Metric } from './metrics'
import { BOTTOM, HEIGHT, linePath, Plot, TOP } from './Plot'
import { nearest, seriesOf, type Window } from './series'

interface Props {
  metric: Metric
  state: Pick<EcoState, 'minutes' | 'history'>
  window: Window
  /** Riegos que se señalan sobre el eje. */
  marks?: readonly number[]
  /** Instante que se examina, común a todas las gráficas; null es la última medición. */
  focus: number | null
  onFocus: (minutes: number | null) => void
}

/** Una magnitud en el tiempo. La lectura del instante señalado va en la cabecera, igual en todas las gráficas. */
export function Chart({ metric, state, window: w, marks = [], focus, onFocus }: Props) {
  const points = seriesOf(state, metric.key, w)
  const at = points[focus === null ? points.length - 1 : nearest(points, focus)]!
  const band = points.filter((p) => p.low !== null)
  return (
    <Plot metric={metric} points={points} window={w} onFocus={onFocus} readout={
      <>
        {at.value === null ? 'Sin plantas' : metric.format(at.value)}
        {w.daily && at.low !== null && at.high !== null && <span className="ml-2 text-[14px] font-normal text-muted">{metric.format(at.low)} a {metric.format(at.high)}</span>}
      </>
    }>
      {(axes) => (
        <>
          {marks.map((m, i) => <path key={i} d={`M${axes.x(m)} ${HEIGHT - BOTTOM}v-7`} className="stroke-ink" strokeWidth="2" />)}
          {w.daily && band.length > 1 && (
            <path d={`${linePath(band, axes, (p) => p.high)}L${linePath([...band].reverse(), axes, (p) => p.low).slice(1)}Z`} className="fill-forest opacity-15" />
          )}
          <path d={linePath(points, axes)} className="fill-none stroke-forest" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          {focus !== null && <path d={`M${axes.x(at.minutes)} ${TOP}V${HEIGHT - BOTTOM}`} className="stroke-ink" strokeWidth="1" />}
          {at.value !== null && <circle cx={axes.x(at.minutes)} cy={axes.y(at.value)} r="4" className="fill-forest stroke-paper" strokeWidth="2" />}
        </>
      )}
    </Plot>
  )
}
