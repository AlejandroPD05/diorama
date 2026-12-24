import { useState } from 'react'
import { getEco, useStudio } from '@/state/studio'
import { type EcoState, MINUTES_PER_DAY } from '@/ecology/types'
import { fileName } from '@/persistence/file'
import { Dialog } from '../Dialog'
import { download } from '../download'
import { dayNumber, moment } from '../format'
import { Icon } from '../Icon'
import { Chart } from './Chart'
import { historyCsv } from './csv'
import { describeEvent, EVENT_FILTERS, type EventFilter, matches } from './events'
import { metricsFor } from './metrics'
import { nearest, type RangeId, RANGES, seriesOf, type Window, windowOf } from './series'

const chip = (active: boolean) => `tabular h-10 rounded-md px-3 font-medium ${active ? 'bg-ink text-paper' : 'text-muted hover:text-ink'}`

const pointLabel = (w: Window, minutes: number) => (w.daily ? `hasta el ${moment(minutes + MINUTES_PER_DAY / 2)}` : moment(minutes))

function DataTable({ state, window: w }: { state: EcoState; window: Window }) {
  const [open, setOpen] = useState(false)
  const metrics = metricsFor(state.history)
  const columns = open ? metrics.map((m) => ({ metric: m, points: seriesOf(state, m.key, w) })) : []
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)} className="mt-4">
      <summary className="w-fit cursor-pointer py-2 font-medium">Ver las mediciones en una tabla</summary>
      {open && (
        <div className="max-h-80 overflow-auto rounded-md border border-line" tabIndex={0} role="region" aria-label="Tabla de mediciones">
          <table className="tabular w-full min-w-[680px] text-right text-[15px]">
            <thead className="sticky top-0 bg-paper">
              <tr>
                <th scope="col" className="px-3 py-2 text-left font-bold">{w.daily ? 'Media de 24 horas' : 'Momento'}</th>
                {metrics.map((m) => <th key={m.key} scope="col" className="px-3 py-2 font-bold">{m.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {columns[0]!.points.map((p, i) => ({ p, i })).reverse().map(({ p, i }) => (
                <tr key={p.minutes} className="border-t border-line">
                  <th scope="row" className="px-3 py-1.5 text-left font-normal whitespace-nowrap first-letter:uppercase">{pointLabel(w, p.minutes)}</th>
                  {columns.map(({ metric, points }) => {
                    const v = points[i]!.value
                    return <td key={metric.key} className="px-3 py-1.5">{v === null ? '—' : metric.format(v)}</td>
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  )
}

/** Cómo ha evolucionado el ecosistema y por qué: seis magnitudes y los sucesos del mismo periodo. */
export function HistoryDialog({ onClose }: { onClose: () => void }) {
  // La instantánea cambia de identidad con cada avance o acción; el estado del motor se muta en el sitio.
  const { plants } = useStudio((s) => s.snapshot)
  const project = useStudio((s) => s.projectName)
  const state = getEco()
  const [range, setRange] = useState<RangeId>('week')
  const [filter, setFilter] = useState<EventFilter | null>(null)
  const [focus, setFocus] = useState<number | null>(null)
  const w = windowOf(state, range)
  const ready = w !== null && w.end > w.start
  const start = state.minutes - RANGES.find((r) => r.id === range)!.minutes
  const events = state.events.filter((e) => e.minutes >= start)
  const shown = events.filter((e) => matches(e, filter)).reverse()
  const marks = w ? events.filter((e) => e.kind === 'watering' && e.minutes >= w.start && e.minutes <= w.end).map((e) => e.minutes) : []
  const times = ready ? seriesOf(state, 'soil', w) : []
  const index = focus === null ? times.length - 1 : nearest(times, focus)
  const label = (i: number) => pointLabel(w!, times[i]!.minutes)

  return (
    <Dialog title="Historial" className="h-[min(88vh,860px)] max-h-[min(88vh,860px)] w-[1040px]" onClose={onClose}>
      <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2 border-b border-line px-5 py-2">
        <div role="group" aria-label="Periodo" className="flex">
          {RANGES.map((r) => <button key={r.id} type="button" aria-pressed={range === r.id} className={chip(range === r.id)} onClick={() => { setRange(r.id); setFocus(null) }}>{r.label}</button>)}
        </div>
        {ready && (
          <label className="flex min-w-60 grow items-center gap-3">
            <span className="sr-only">Momento que se examina</span>
            <input type="range" min={0} max={times.length - 1} value={index} aria-valuetext={label(index)}
              onChange={(e) => setFocus(Number(e.target.value) === times.length - 1 ? null : times[Number(e.target.value)]!.minutes)} />
            <span className="tabular block w-44 shrink-0 text-right font-bold first-letter:uppercase">{focus !== null ? label(index) : w.daily ? 'Últimas 24 horas' : 'Última medición'}</span>
          </label>
        )}
      </div>
      <div className="min-h-0 grow overflow-y-auto overscroll-contain px-5 py-4">
        {ready ? (
          <>
            <div className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
              {metricsFor(state.history).map((m) => (
                <Chart key={m.key} metric={m} state={state} window={w} focus={focus} onFocus={setFocus}
                  marks={m.key === 'soil' ? marks : undefined} />
              ))}
            </div>
            <p className="mt-3 text-[14px] text-muted">
              {w.daily ? 'Cada punto es la media de 24 horas; la franja va del mínimo al máximo.' : 'Una medición por hora.'}{marks.length > 0 && ' Las marcas de la humedad del sustrato son riegos.'}
              {w.end - w.start < RANGES.find((r) => r.id === range)!.minutes && ` Solo hay mediciones desde el ${moment(w.start)}.`}
            </p>
            <button type="button" className="mt-3 flex h-10 items-center gap-2 rounded-md border border-line px-3 font-medium hover:border-muted active:translate-y-px"
              onClick={() => download(fileName(`${project} hasta el día ${dayNumber(state.minutes)}`, '.csv'), new Blob([historyCsv(state, w, plants)], { type: 'text/csv;charset=utf-8' }))}>
              <Icon name="download" className="size-4.5" /> Descargar en CSV
            </button>
            <DataTable state={state} window={w} />
          </>
        ) : <p className="text-muted">Aún no hay mediciones suficientes. Se toma una por cada hora del ecosistema: deja correr el tiempo o avanza un día.</p>}

        <section aria-labelledby="events-title" className="mt-6">
          <h3 id="events-title" className="font-serif text-[19px] font-medium">Sucesos</h3>
          <div role="group" aria-label="Tipo de suceso" className="-mx-3 my-2 flex flex-wrap">
            <button type="button" aria-pressed={filter === null} className={chip(filter === null)} onClick={() => setFilter(null)}>Todos {events.length}</button>
            {EVENT_FILTERS.map((f) => {
              const count = events.filter((e) => matches(e, f.id)).length
              return <button key={f.id} type="button" aria-pressed={filter === f.id} className={chip(filter === f.id)} onClick={() => setFilter(f.id)}>{f.label} {count}</button>
            })}
          </div>
          {shown.length ? (
            <ul aria-label="Sucesos del periodo">
              {shown.map((e) => {
                const text = describeEvent(e, plants)
                return (
                  <li key={e.id} data-event={e.kind} className="flex flex-wrap gap-x-5 border-t border-line py-2 hover:bg-line/40" onPointerEnter={() => setFocus(e.minutes)} onPointerLeave={() => setFocus(null)}>
                    <span className="tabular block w-28 shrink-0 text-muted first-letter:uppercase">{moment(e.minutes)}</span>
                    <span className="min-w-52 font-bold">{text.title}</span>
                    <span className="text-muted">{text.detail}</span>
                  </li>
                )
              })}
            </ul>
          ) : <p className="text-muted">No ha ocurrido nada de este tipo en el periodo.</p>}
        </section>
      </div>
    </Dialog>
  )
}
