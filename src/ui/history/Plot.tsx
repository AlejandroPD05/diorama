import type { PointerEvent, ReactNode } from 'react'
import { clockTime, dayNumber } from '../format'
import type { Metric } from './metrics'
import { niceScale, type Point, timeTicks, type Window } from './series'

const WIDTH = 300
export const HEIGHT = 104
const LEFT = 40
const RIGHT = 8
export const TOP = 8
export const BOTTOM = 20

export interface Axes { x: (minutes: number) => number; y: (value: number) => number }

export const linePath = (points: readonly Point[], { x, y }: Axes, value: (p: Point) => number | null = (p) => p.value) => {
  let path = ''
  let drawing = false
  for (const p of points) {
    const v = value(p)
    if (v === null) drawing = false
    else {
      path += `${drawing ? 'L' : 'M'}${x(p.minutes).toFixed(1)} ${y(v).toFixed(1)}`
      drawing = true
    }
  }
  return path
}

interface Props {
  metric: Metric
  /** Todo lo que debe caber en el eje vertical. */
  points: readonly Point[]
  window: Window
  readout: ReactNode
  onFocus: (minutes: number | null) => void
  children: (axes: Axes) => ReactNode
}

/** Ejes, rejilla y lectura comunes a las gráficas de una magnitud en el tiempo. */
export function Plot({ metric, points, window: w, readout, onFocus, children }: Props) {
  const scale = niceScale(points, metric.span, 0, metric.ceiling)
  const x = (m: number) => LEFT + ((m - w.start) / Math.max(1, w.end - w.start)) * (WIDTH - LEFT - RIGHT)
  const y = (v: number) => HEIGHT - BOTTOM - ((v - scale.min) / (scale.max - scale.min)) * (HEIGHT - TOP - BOTTOM)
  const point = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const ratio = (((e.clientX - box.left) / box.width) * WIDTH - LEFT) / (WIDTH - LEFT - RIGHT)
    onFocus(w.start + Math.min(1, Math.max(0, ratio)) * (w.end - w.start))
  }
  return (
    <figure data-metric={metric.key}>
      <figcaption className="flex items-baseline justify-between gap-3">
        <span className="text-muted">{metric.label}</span>
        <span className="tabular text-[17px] font-bold">{readout}</span>
      </figcaption>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="mt-1 block w-full touch-pan-y" aria-hidden="true" onPointerMove={point} onPointerDown={point} onPointerLeave={(e) => e.pointerType === 'mouse' && onFocus(null)}>
        {scale.ticks.map((t) => (
          <g key={t}>
            <path d={`M${LEFT} ${y(t)}H${WIDTH - RIGHT}`} className="stroke-line" strokeWidth="1" />
            <text x={LEFT - 6} y={y(t) + 4} textAnchor="end" className="tabular fill-muted text-[11px]">{metric.tick(t)}</text>
          </g>
        ))}
        {timeTicks(w).map((t) => (
          <text key={t.minutes} x={x(t.minutes)} y={HEIGHT - 5} textAnchor={x(t.minutes) > WIDTH - 24 ? 'end' : x(t.minutes) < LEFT + 14 ? 'start' : 'middle'} className="tabular fill-muted text-[11px]">
            {t.kind === 'day' ? `Día ${dayNumber(t.minutes)}` : clockTime(t.minutes)}
          </text>
        ))}
        {children({ x, y })}
      </svg>
    </figure>
  )
}
