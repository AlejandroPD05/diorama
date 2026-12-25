import { type ReactNode, useRef, useState } from 'react'
import { type CalibrationFit, type Reading } from '@/domain/calibration'
import { isPlausible, localMinutes, parseReadings, READINGS_HEADER, writeReadings } from '@/domain/readings'
import { MAX_SPAN_DAYS, MIN_READINGS, readiness } from '@/ecology/calibration'
import { fileName } from '@/persistence/file'
import { useCalibration } from '@/state/calibration'
import { useStudio } from '@/state/studio'
import { Dialog } from '../Dialog'
import { download } from '../download'
import { celsius, hours, milliliters, percent } from '../format'
import { Icon } from '../Icon'
import { CalibrationChart } from './CalibrationChart'
import { describeFactors, formatMagnitude, MAGNITUDE_NAME, measuredIn, PROBLEM, verdict } from './text'

const button = 'flex h-10 items-center gap-2 rounded-md border border-line px-3 font-medium hover:border-muted active:translate-y-px'
const input = 'tabular h-10 w-full rounded-md border border-line bg-transparent px-2'
const when = new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
const toCsv = (content: string) => new Blob(['\uFEFF', content], { type: 'text/csv;charset=utf-8' })
const MAX_FILE = 2_000_000

/** Ahora, como lo espera un campo de fecha y hora local. */
function nowField(): string {
  const d = new Date()
  return new Date(localMinutes(d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()) * 60_000).toISOString().slice(0, 16)
}

function AddReading({ onAdd }: { onAdd: (r: Reading) => void }) {
  const [problem, setProblem] = useState('')
  const field = (name: string, label: string, props: { min: number; max: number; step: number }) => (
    <label className="grid gap-1">
      <span className="text-[15px] text-muted">{label}</span>
      <input name={name} type="number" inputMode="decimal" {...props} className={input} />
    </label>
  )
  return (
    <form className="grid grid-cols-2 items-end gap-x-3 gap-y-2 sm:grid-cols-[13rem_repeat(4,minmax(0,1fr))_auto]" onSubmit={(e) => {
      e.preventDefault()
      const form = e.currentTarget
      const data = new FormData(form)
      const value = (name: string, by: number) => (data.get(name) === '' ? null : Number(data.get(name)) / by)
      const [date, time] = String(data.get('moment')).split('T')
      const [year, month, day] = (date ?? '').split('-').map(Number)
      const [hour, minute] = (time ?? '').split(':').map(Number)
      const reading: Reading = { minutes: localMinutes(year!, month!, day!, hour!, minute!), temperature: value('temperature', 1), humidity: value('humidity', 100), soil: value('soil', 100), water: value('water', 1000) }
      if (!Number.isFinite(reading.minutes) || !isPlausible(reading)) {
        setProblem('Escribe la fecha, con las cuatro cifras del año, y al menos una medición o un riego.')
        return
      }
      setProblem('')
      onAdd(reading)
      for (const name of ['temperature', 'humidity', 'soil', 'water']) (form.elements.namedItem(name) as HTMLInputElement).value = ''
    }}>
      <label className="grid gap-1 max-sm:col-span-2">
        <span className="text-[15px] text-muted">Fecha y hora</span>
        <input name="moment" type="datetime-local" required min="1971-01-01T00:00" max="2099-12-31T23:59" defaultValue={nowField()} className={input} />
      </label>
      {field('temperature', 'Temperatura (°C)', { min: -40, max: 80, step: 0.1 })}
      {field('humidity', 'Aire (%)', { min: 0, max: 100, step: 0.1 })}
      {field('soil', 'Sustrato (%)', { min: 0, max: 150, step: 0.1 })}
      {field('water', 'Riego (ml)', { min: 0, max: 50_000, step: 1 })}
      <button type="submit" className={`${button} justify-center max-sm:col-span-2`}>Anotar</button>
      {problem && <p role="alert" className="col-span-full text-clay">{problem}</p>}
    </form>
  )
}

function ReadingsTable({ readings, onRemove }: { readings: readonly Reading[]; onRemove: (minutes: number) => void }) {
  const cell = (v: number | null, format: (v: number) => string) => <td className="px-3 py-1">{v === null ? '—' : format(v)}</td>
  const body = useRef<HTMLTableSectionElement>(null)
  const drop = (minutes: number, i: number) => {
    onRemove(minutes)
    // La fila enfocada desaparece: el foco pasa a la que ocupa su lugar.
    requestAnimationFrame(() => {
      const left = body.current?.querySelectorAll('button')
      const next = left?.[Math.min(i, left.length - 1)] ?? document.getElementById('readings-title')
      next?.focus()
    })
  }
  return (
    <div className="max-h-56 overflow-auto rounded-md border border-line" tabIndex={0} role="region" aria-label="Lecturas anotadas">
      <table className="tabular w-full min-w-[560px] text-right text-[15px]">
        <thead className="sticky top-0 bg-paper">
          <tr>
            <th scope="col" className="px-3 py-2 text-left">Momento</th><th scope="col" className="px-3 py-2">Temperatura</th><th scope="col" className="px-3 py-2">Aire</th>
            <th scope="col" className="px-3 py-2">Sustrato</th><th scope="col" className="px-3 py-2">Riego</th><td />
          </tr>
        </thead>
        <tbody ref={body}>
          {[...readings].reverse().map((r, i) => {
            const label = when.format(r.minutes * 60_000)
            return (
              <tr key={r.minutes} className="border-t border-line">
                <th scope="row" className="px-3 py-1 text-left font-normal whitespace-nowrap">{label}</th>
                {cell(r.temperature, celsius)}{cell(r.humidity, percent)}{cell(r.soil, percent)}{cell(r.water, (v) => milliliters(v * 1000))}
                <td className="w-10"><button type="button" onClick={() => drop(r.minutes, i)} aria-label={`Quitar la lectura del ${label}`} className="grid size-8 place-items-center rounded-md hover:bg-line"><Icon name="trash" className="size-4" /></button></td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/** Error medio antes y después, con las unidades de cada magnitud. */
function Errors({ fit: { before, after } }: { fit: Pick<CalibrationFit, 'before' | 'after'> }) {
  return (
    <table className="tabular w-full max-w-[34rem] text-right">
      <caption className="mb-1 text-left text-muted">Diferencia media entre el modelo y lo medido</caption>
      <thead><tr className="text-[15px] text-muted"><td /><th scope="col" className="py-1 font-normal">Sin ajustar</th><th scope="col" className="py-1 font-normal">Ajustado</th></tr></thead>
      <tbody>
        {measuredIn(before).map((m) => (
          <tr key={m} className="border-t border-line">
            <th scope="row" className="py-1.5 text-left font-normal">{MAGNITUDE_NAME[m]}</th>
            <td>{formatMagnitude[m](before[m]!)}</td>
            <td className="font-bold">{formatMagnitude[m](after[m]!)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

const Findings = ({ fit }: { fit: Pick<CalibrationFit, 'factors'> }) => {
  const list = describeFactors(fit.factors)
  return list.length ? <ul className="grid gap-1">{list.map((t) => <li key={t}>{t}</li>)}</ul> : null
}

function Legend() {
  const items: [string, ReactNode][] = [
    ['Tus lecturas', <circle key="a" cx="14" cy="4" r="3" className="fill-ink" />],
    ['Modelo sin ajustar', <path key="b" d="M1 4H27" className="stroke-muted" strokeWidth="1.5" strokeDasharray="2 4" strokeLinecap="round" />],
    ['Modelo ajustado', <path key="c" d="M1 4H27" className="stroke-forest" strokeWidth="2" />],
  ]
  return (
    <ul aria-label="Leyenda" className="flex flex-wrap gap-x-6 gap-y-1 text-[15px]">
      {items.map(([label, mark]) => <li key={label} className="flex items-center gap-2"><svg viewBox="0 0 28 8" className="h-2 w-7" aria-hidden="true">{mark}</svg>{label}</li>)}
    </ul>
  )
}

/** Ajusta el modelo a un terrario de verdad a partir de lo que se ha medido en él. */
export function CalibrationDialog({ onClose }: { onClose: () => void }) {
  const { status, progress, result, outdated, add, remove, removeAll, run, cancel, apply, withdraw } = useCalibration()
  const calibration = useStudio((s) => s.design.calibration)
  const environment = useStudio((s) => s.design.environment)
  const project = useStudio((s) => s.projectName)
  const readings = calibration?.readings ?? []
  const fit = calibration?.fit ?? null
  const picker = useRef<HTMLInputElement>(null)
  const [notice, setNotice] = useState<{ text: string; bad: boolean } | null>(null)
  const [focus, setFocus] = useState<number | null>(null)
  const ready = readiness(readings)
  const searching = status === 'running'
  const applied = result !== null && fit !== null && JSON.stringify(fit.factors) === JSON.stringify(result.factors)

  const load = async (file: File) => {
    if (file.size > MAX_FILE) return setNotice({ text: 'El archivo es demasiado grande para ser una lista de lecturas.', bad: true })
    const parsed = parseReadings(await file.text())
    if ('problem' in parsed) return setNotice({ text: PROBLEM[parsed.problem], bad: true })
    if (!parsed.readings.length) return setNotice({ text: 'No se ha entendido ninguna fila. Las fechas deben ser como 2026-05-14 09:30 o 14/05/2026 09:30.', bad: true })
    const dropped = add(parsed.readings)
    const n = parsed.readings.length
    setNotice({
      text: [`${n === 1 ? 'Se ha añadido una lectura' : `Se han añadido ${n} lecturas`}.`, parsed.rejected ? `${parsed.rejected === 1 ? 'Una fila no se ha entendido' : `${parsed.rejected} filas no se han entendido`} y se ha dejado fuera.` : '', dropped ? 'Había demasiadas: se han quitado las más antiguas.' : ''].filter(Boolean).join(' '),
      bad: false,
    })
  }

  return (
    <Dialog title="Calibrar con mediciones reales" className="h-[min(88vh,860px)] max-h-[min(88vh,860px)] w-[1040px]" onClose={onClose}>
      <div className="min-h-0 grow overflow-y-auto overscroll-contain px-5 py-4">
        <div className="grid gap-6">
          <p className="max-w-[68ch] text-muted">
            Si tienes un terrario de verdad parecido a este, anota lo que midas en él. El modelo busca en qué se diferencia del tuyo y se corrige. Basta con un termohigrómetro; la humedad del sustrato es opcional.
          </p>

          <section aria-labelledby="readings-title" className="grid gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <h3 id="readings-title" tabIndex={-1} className="grow font-serif text-[19px] font-medium">Lecturas{readings.length > 0 && <span className="tabular ml-2 text-muted">{readings.length}</span>}</h3>
              <input ref={picker} type="file" accept=".csv,.txt,.tsv,text/csv" hidden data-readings onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) void load(file)
              }} />
              <button type="button" className={button} onClick={() => picker.current?.click()}><Icon name="open" className="size-4.5" /> Importar CSV</button>
              {readings.length ? (
                <>
                  <button type="button" className={button} onClick={() => download(fileName(`${project} lecturas`, '.csv'), toCsv(writeReadings(readings)))}><Icon name="download" className="size-4.5" /> Descargar CSV</button>
                  <button type="button" className={`${button} text-clay`} onClick={() => { removeAll(); setNotice({ text: 'Lecturas quitadas. Deshacer las recupera.', bad: false }) }}>Quitar todas</button>
                </>
              ) : (
                <button type="button" className={button} onClick={() => download('lecturas.csv', toCsv(`${READINGS_HEADER}\r\n`))}><Icon name="download" className="size-4.5" /> Plantilla CSV</button>
              )}
            </div>
            {notice && <p role={notice.bad ? 'alert' : 'status'} className={notice.bad ? 'text-clay' : 'text-muted'}>{notice.text}</p>}
            <AddReading onAdd={(r) => { add([r]); setNotice(null) }} />
            {readings.length > 0 && <ReadingsTable readings={readings} onRemove={remove} />}
          </section>

          <section aria-labelledby="fit-title" className="grid gap-3">
            <h3 id="fit-title" className="font-serif text-[19px] font-medium">Ajuste</h3>
            <p className="max-w-[68ch] text-muted">
              Se compara con este terrario tal como está ahora: sala a {celsius(environment.roomTemperature)}, {hours(environment.photoperiod)} de luz y tapa abierta al {percent(environment.ventilation)}{environment.heldHumidity !== null && `, con la humedad del aire mantenida al ${percent(environment.heldHumidity)}`}. Comprueba antes que se parece al tuyo.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              {/* Un solo botón: si se cambiara por otro, el foco se perdería. */}
              <button type="button" aria-disabled={!searching && !ready.ok} onClick={searching ? cancel : ready.ok ? run : undefined}
                className={searching || result ? button : 'h-10 rounded-md bg-forest px-5 font-bold text-on-forest hover:opacity-90 active:translate-y-px aria-disabled:opacity-45 aria-disabled:active:translate-y-0'}>
                {searching ? 'Cancelar' : 'Buscar el ajuste'}
              </button>
              <p role="status" className="sr-only">{searching ? 'Buscando el ajuste. Puede tardar un minuto.' : result ? `Ajuste listo. ${verdict(result)}` : ''}</p>
              {searching && (
                <>
                  <div role="progressbar" aria-label="Buscando el ajuste" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} className="h-1.5 w-56 overflow-hidden rounded-full bg-line">
                    <div className="h-full origin-left bg-forest" style={{ transform: `scaleX(${progress})` }} />
                  </div>
                  <span className="text-muted">Probando ajustes. Puede tardar un minuto.</span>
                </>
              )}
              {outdated && ready.ok && <p role="status">Han cambiado las lecturas o el terrario: hay que buscar el ajuste otra vez.</p>}
              {!ready.ok && <p className="text-muted">{ready.reason === 'few' ? `Hacen falta al menos ${MIN_READINGS} mediciones.` : 'Las mediciones deben abarcar un día entero, mejor varios.'}</p>}
              {ready.ok && status === 'idle' && !result && !outdated && <p className="text-muted">Se usan las lecturas de las últimas {MAX_SPAN_DAYS / 7} semanas.</p>}
            </div>
            {status === 'failed' && <p role="alert" className="text-clay">No se ha podido calcular el ajuste. Vuelve a intentarlo.</p>}

            {fit && (
              <div className="grid gap-3 rounded-md border border-line p-4">
                <p><b>Este terrario usa el modelo ajustado</b> con {fit.readings} mediciones.{result && !applied && ' Debajo está el de la última búsqueda.'}</p>
                {(!result || applied) && <Findings fit={fit} />}
                {!result && <Errors fit={fit} />}
                <button type="button" className={`${button} w-fit`} onClick={withdraw}>Volver al modelo general</button>
              </div>
            )}
            {result && (
              <div className="grid gap-4">
                {!applied && (
                  <>
                    <p className="font-bold">{verdict(result)}</p>
                    {!result.useless && <Findings fit={result} />}
                    {!result.useless && <button type="button" onClick={apply} className="h-10 w-fit rounded-md bg-forest px-5 font-bold text-on-forest hover:opacity-90 active:translate-y-px">Usar el modelo ajustado</button>}
                  </>
                )}
                <Errors fit={result} />
                <Legend />
                <div className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                  {measuredIn(result.before).map((m) => <CalibrationChart key={m} magnitude={m} result={result} readings={result.source} focus={focus} onFocus={setFocus} />)}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </Dialog>
  )
}
