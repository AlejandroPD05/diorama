import { useEditor } from '@/state/editor'
import { useStudio } from '@/state/studio'
import type { HistoryKey, Severity } from '@/ecology/types'
import { describeDiagnosis, isEasing, SEVERITY_LABEL, verdict } from './diagnosis'
import { healthLabel, moment, percent } from './format'
import { Icon } from './Icon'

const DRIFT_NAME: Record<HistoryKey, string> = {
  temperature: 'la temperatura', humidity: 'la humedad del aire', soil: 'la humedad del sustrato', light: 'la luz', nutrients: 'los nutrientes', health: 'la salud de las plantas',
  springtails: 'la población de colémbolos', isopods: 'la población de cochinillas',
}
const stabilityLabel = (v: number) => (v >= 0.8 ? 'Alta' : v >= 0.5 ? 'Media' : 'Baja')

function Fact({ label, value, children }: { label: string; value: string; children?: string }) {
  return (
    <div>
      <dt className="float-left mr-3 text-muted">{label}</dt>
      <dd className="tabular text-right font-bold">{value}</dd>
      {children && <dd className="clear-both text-[14px] text-muted">{children}</dd>}
    </div>
  )
}

/** Salud, estabilidad y evolución. Las fórmulas están en docs/ECOLOGICAL_MODEL.md, §8. */
export function General() {
  const { health, stability, drifting, trend } = useStudio((s) => s.snapshot.assessment)
  const points = trend ? Math.round(Math.abs(trend.change) * 100) : 0
  const since = trend?.days === 1 ? 'desde ayer' : `en ${trend?.days} días`
  return (
    <dl className="grid gap-2">
      <Fact label="Salud" value={health === null ? 'Sin plantas' : `${healthLabel(health)}, ${percent(health)}`} />
      <Fact label="Estabilidad" value={stability === null ? 'Faltan datos' : `${stabilityLabel(stability)}, ${percent(stability)}`}>
        {stability === null ? 'Hacen falta dos días de mediciones.' : drifting && stability < 0.8 ? `Lo que más cambia es ${DRIFT_NAME[drifting]}.` : undefined}
      </Fact>
      {health !== null && (
        <Fact label="Evolución"
          value={!trend ? 'Faltan datos' : trend.direction === 'steady' ? `Sin cambios ${since}` : `${trend.direction === 'up' ? 'Mejora' : 'Empeora'} ${points} puntos ${since}`}>
          {trend ? undefined : 'Hace falta un día de mediciones.'}
        </Fact>
      )}
    </dl>
  )
}

const SEVERITY_STYLE: Record<Severity, string> = {
  info: 'border-muted text-muted', notice: 'border-ink', warning: 'border-clay text-clay', critical: 'border-clay bg-clay text-paper',
}

export function Diagnoses() {
  const { diagnoses, plants, minutes, assessment } = useStudio((s) => s.snapshot)
  const summary = verdict(diagnoses, plants, assessment)
  const select = useEditor((s) => s.select)
  return (
    <div className="grid gap-1">
      {summary && <p>{summary}</p>}
      <ul>
        {diagnoses.map((d) => {
          const text = describeDiagnosis(d, plants)
          return (
            <li key={d.kind} data-diagnosis={d.kind} className="border-t border-line first:border-t-0">
              <details className="group">
                <summary className="cursor-pointer list-none py-2.5 [&::-webkit-details-marker]:hidden">
                  <span className="flex items-start justify-between gap-2 font-bold">{text.title} <Icon name="chevron" className="mt-0.5 size-4 transition-transform group-open:rotate-90" /></span>
                  <span className="mt-1 flex items-center gap-2 text-[14px] text-muted">
                    <span className={`rounded border px-1.5 leading-5 font-medium ${SEVERITY_STYLE[d.severity]}`}>{SEVERITY_LABEL[d.severity]}</span>
                    {isEasing(d, minutes) ? 'Remitiendo' : `Desde el ${moment(d.since)}`}
                  </span>
                </summary>
                <div className="grid gap-2 pb-3 text-[15px]">
                  <p>{text.explanation}</p>
                  <p><span className="font-bold">Qué puedes hacer.</span> {text.intervention}</p>
                  {d.plants.length > 0 && (
                    <button type="button" onClick={() => select(d.plants[0]!)} className="h-9 w-fit rounded-md border border-line px-3 font-medium hover:border-muted">
                      {d.plants.length === 1 ? 'Ver la planta' : d.kind === 'decomposing' ? 'Ver una de ellas' : 'Ver la más afectada'}
                    </button>
                  )}
                </div>
              </details>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
