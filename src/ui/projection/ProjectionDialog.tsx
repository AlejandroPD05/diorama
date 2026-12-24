import { useState } from 'react'
import { PROJECTION_DAYS, type Scenario, type Watering } from '@/ecology/projection'
import { type ProjectionResult, useProjection } from '@/state/projection'
import { useStudio } from '@/state/studio'
import { Dialog } from '../Dialog'
import { describeDiagnosis } from '../diagnosis'
import { celsius, hours, liters, milliliters, moment, percent } from '../format'
import { describeEvent } from '../history/events'
import { metricsFor } from '../history/metrics'
import { Slider } from '../modes/Conditions'
import { plantList } from '../names'
import { divergence, type Future, futureOf, groupEvents, isDaily } from './outcome'
import { ProjectionChart } from './ProjectionChart'
import { type Question, useForm } from './store'

const QUESTIONS: { id: Question; label: string }[] = [
  { id: 'stop-watering', label: 'dejo de regar' },
  { id: 'water', label: 'riego cada pocos días' },
  { id: 'temperature', label: 'cambia la temperatura de la sala' },
  { id: 'light', label: 'cambian las horas de luz' },
  { id: 'ventilation', label: 'abro o cierro la tapa' },
]

const everyLabel = (days: number) => (days === 1 ? 'cada día' : `cada ${days} días`)
const wateringLabel = (w: Watering) => `${liters(w.liters)} ${everyLabel(w.everyDays)}`

function phrase(s: Scenario): string {
  switch (s.kind) {
    case 'stop-watering': return 'dejas de regar'
    case 'water': return `riegas ${wateringLabel(s)}`
    case 'temperature': return `la sala está a ${celsius(s.value)}`
    case 'light': return `hay ${hours(s.value)} de luz al día`
    case 'ventilation': return `la tapa está abierta al ${percent(s.value)}`
  }
}

function QuestionForm() {
  const form = useForm()
  const environment = useStudio((s) => s.design.environment)
  const { status, run } = useProjection()
  const { question, days } = form
  const temperature = form.temperature ?? environment.roomTemperature
  const light = form.light ?? environment.photoperiod
  const ventilation = form.ventilation ?? environment.ventilation
  const scenario = (): Scenario =>
    question === 'stop-watering' ? { kind: question }
      : question === 'water' ? { kind: question, liters: form.amount / 1000, everyDays: form.every }
        : { kind: question, value: { temperature, light, ventilation }[question] }
  return (
    <form className="flex shrink-0 flex-wrap items-end gap-x-6 gap-y-3 border-b border-line px-5 py-4" onSubmit={(e) => {
      e.preventDefault()
      run(scenario(), days)
    }}>
      <label className="grid gap-1">
        <span className="text-muted">¿Qué pasaría si…</span>
        <select value={question} onChange={(e) => useForm.setState({ question: e.target.value as Question })} className="h-10 rounded-md border border-line bg-paper px-2 font-bold hover:border-muted">
          {QUESTIONS.map((q) => <option key={q.id} value={q.id}>{q.label}</option>)}
        </select>
      </label>
      {question === 'water' && (
        <>
          <div className="w-44"><Slider label="Cantidad" value={form.amount} min={20} max={400} step={20} format={milliliters} onChange={(amount) => useForm.setState({ amount })} /></div>
          <div className="w-44"><Slider label="Frecuencia" value={form.every} min={1} max={15} step={1} format={everyLabel} onChange={(every) => useForm.setState({ every })} /></div>
        </>
      )}
      {question === 'temperature' && <div className="w-52"><Slider label="Temperatura" value={temperature} min={2} max={40} step={0.5} format={celsius} onChange={(v) => useForm.setState({ temperature: v })} /></div>}
      {question === 'light' && <div className="w-52"><Slider label="Horas de luz" value={light} min={0} max={24} step={0.5} format={hours} onChange={(v) => useForm.setState({ light: v })} /></div>}
      {question === 'ventilation' && <div className="w-52"><Slider label="Apertura" value={ventilation} min={0} max={1} step={0.01} format={percent} onChange={(v) => useForm.setState({ ventilation: v })} /></div>}
      <div className="w-52"><Slider label="Durante" value={days} min={PROJECTION_DAYS.min} max={PROJECTION_DAYS.max} step={1} format={(v) => (v === 1 ? '1 día' : `${v} días`)} onChange={(v) => useForm.setState({ days: v })} /></div>
      <button type="submit" disabled={status === 'running'} className="h-10 rounded-md bg-forest px-5 font-bold text-on-forest hover:opacity-90 active:translate-y-px disabled:opacity-60">
        {status === 'running' ? 'Calculando…' : 'Calcular'}
      </button>
    </form>
  )
}

function Result({ result }: { result: ProjectionResult }) {
  const [focus, setFocus] = useState<number | null>(null)
  const { scenario, habit, same, baseline, altered } = result
  const { plants } = altered
  const base = futureOf(baseline)
  const alt = futureOf(altered)
  const parting = same ? null : divergence(altered, baseline)
  const usual = habit ? `riegas ${wateringLabel(habit)}, según tus riegos recientes` : 'no riegas, como en las últimas dos semanas'
  const events = groupEvents(altered.events)
  const problems = altered.diagnoses.filter((d) => d.severity === 'warning' || d.severity === 'critical')
  const daily = isDaily(result)
  const summary = ({ health, soil, deaths }: Future) => (
    <>
      {health === null ? 'No quedan plantas' : <>La salud media es del <b>{percent(health)}</b></>} y el sustrato queda al <b>{percent(soil)}</b>.{' '}
      {deaths.length === 0 ? health !== null && 'No muere ninguna planta.'
        : deaths.length === 1 ? `Muere ${plantList([deaths[0]!.id], plants)} el ${moment(deaths[0]!.minutes)}.`
          : `Mueren ${plantList(deaths.map((d) => d.id), plants)}, la primera el ${moment(deaths[0]!.minutes)}.`}
    </>
  )
  return (
    <div className="grid gap-5">
      <div>
        <p className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] text-muted">
          <span className="rounded border border-hypothesis px-1.5 font-bold text-hypothesis">Proyección</span>
          Calculada con el modelo desde el {moment(baseline.start)} hasta el {moment(baseline.end)}. No ha ocurrido ni cambia tu ecosistema.
        </p>
        <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
          <div>
            <dt className="font-serif text-[19px] font-medium">Si {phrase(scenario)}</dt>
            <dd>{summary(alt)}</dd>
          </div>
          {!same && (
            <div>
              <dt className="font-serif text-[19px] font-medium">Si todo sigue igual</dt>
              <dd>{summary(base)}</dd>
            </div>
          )}
        </dl>
        <p className="mt-3">
          {same ? 'Es lo que ya haces, así que no hay nada con lo que compararlo.'
            : parting === null ? 'En este plazo las plantas apenas notan la diferencia.' : `Las plantas empiezan a notar la diferencia el ${moment(parting)}.`}
          {!same && <span className="text-muted"> «Todo sigue igual» supone que {usual}.</span>}
        </p>
      </div>
      <div>
        <ul aria-label="Leyenda" className="mb-3 flex flex-wrap gap-x-6 gap-y-1 text-[15px]">
          {[['Medido', 'stroke-forest', undefined], ['Previsto si todo sigue igual', 'stroke-forest', '2 4'], ...(same ? [] : [[`Previsto si ${phrase(scenario)}`, 'stroke-hypothesis', '7 4']])].map(([label, color, dash]) => (
            <li key={label} className="flex items-center gap-2">
              <svg viewBox="0 0 28 4" className="h-1 w-7" aria-hidden="true"><path d="M1 2H27" className={color} strokeWidth="2" strokeDasharray={dash} strokeLinecap={dash === '7 4' ? 'butt' : 'round'} /></svg>
              {label}
            </li>
          ))}
        </ul>
        <div className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
          {metricsFor(result.measured, result.baseline.history, result.altered.history).map((m) => <ProjectionChart key={m.key} metric={m} result={result} focus={focus} onFocus={setFocus} />)}
        </div>
        <p className="tabular mt-3 text-[14px] text-muted">
          {daily ? 'Cada punto es la media de 24 horas. ' : 'Un valor por hora. '}
          {focus === null ? `Las cifras son las ${daily ? 'de las últimas 24 horas' : 'del final'} del plazo. Recorre una gráfica para ver otro momento.` : `Cifras en torno al ${moment(focus)}.`}
        </p>
      </div>
      {problems.length > 0 && (
        <section aria-label="Problemas previstos">
          <h3 className="font-serif text-[19px] font-medium">Problemas al final del plazo</h3>
          <ul className="mt-1 grid gap-2">
            {problems.map((d) => {
              const text = describeDiagnosis(d, plants)
              return <li key={d.kind}><b>{text.title}.</b> {text.explanation}</li>
            })}
          </ul>
        </section>
      )}
      <section aria-label="Sucesos previstos">
        <h3 className="font-serif text-[19px] font-medium">Qué ocurriría</h3>
        {events.length ? (
          <ul className="mt-1">
            {events.map(({ first: e, count, until }) => {
              const text = describeEvent(e, plants)
              return (
                <li key={e.id} className="flex flex-wrap gap-x-5 border-t border-line py-2 first:border-t-0">
                  <span className="tabular block w-28 shrink-0 text-muted first-letter:uppercase">{moment(e.minutes)}</span>
                  <span className="min-w-52 font-bold">{text.title}</span>
                  <span className="text-muted">{count > 1 ? `${count} veces, hasta el ${moment(until)}.` : text.detail}</span>
                </li>
              )
            })}
          </ul>
        ) : <p className="text-muted">Nada reseñable en este plazo.</p>}
      </section>
    </div>
  )
}

/** «¿Qué sucedería si…?»: el motor avanza dos copias del ecosistema, con y sin el cambio, y se comparan. */
export function ProjectionDialog({ onClose }: { onClose: () => void }) {
  const { status, result } = useProjection()
  return (
    <Dialog title="¿Y si…?" className="h-[min(88vh,860px)] max-h-[min(88vh,860px)] w-[1040px]" onClose={onClose}>
      {/* Con poco alto se desplaza todo junto: el formulario fijo no dejaría ver una gráfica entera. */}
      <div className="flex min-h-0 grow flex-col short:block short:overflow-y-auto short:overscroll-contain">
        <QuestionForm />
        <div className="min-h-0 grow overflow-y-auto overscroll-contain px-5 py-4 short:overflow-visible" tabIndex={0} role="region" aria-label="Resultado de la proyección" aria-busy={status === 'running'}>
          <p role="status" className="sr-only">{status === 'running' ? 'Calculando la proyección' : result ? 'Proyección lista' : ''}</p>
          {status === 'failed' ? <p role="alert" className="text-clay">No se ha podido calcular la proyección. Vuelve a intentarlo.</p>
            : result ? <div className={status === 'running' ? 'opacity-50' : ''}><Result key={result.baseline.start} result={result} /></div>
              : <p className="max-w-[60ch] text-muted">Elige una pregunta y un plazo. El modelo avanza una copia de tu ecosistema con ese cambio y otra sin él, y te enseña en qué se diferencian. El original no se toca.</p>}
        </div>
      </div>
    </Dialog>
  )
}
