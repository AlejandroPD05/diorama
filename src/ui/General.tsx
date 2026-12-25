import { canPrune } from '@/ecology'
import { useEditor } from '@/state/editor'
import { useStudio } from '@/state/studio'
import type { Diagnosis, HistoryKey, PlantState, Severity } from '@/ecology/types'
import { Aftermath } from './Aftermath'
import { describeDiagnosis, isEasing, SEVERITY_LABEL, verdict } from './diagnosis'
import { useFocusReturn } from './focus'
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

/** Había plantas y no queda ninguna viva. */
export const isLifeless = (plants: readonly PlantState[]) => plants.length > 0 && !plants.some((p) => p.alive)

/** Salud, estabilidad y evolución. Las fórmulas están en docs/ECOLOGICAL_MODEL.md, §8. */
export function General() {
  const { health, stability, drifting, trend } = useStudio((s) => s.snapshot.assessment)
  const lifeless = useStudio((s) => isLifeless(s.snapshot.plants))
  const points = trend ? Math.round(Math.abs(trend.change) * 100) : 0
  const since = trend?.days === 1 ? 'desde ayer' : `en ${trend?.days} días`
  // Sin nada vivo, un ambiente estable no es una buena noticia.
  if (lifeless) return <dl><Fact label="Salud" value="Sin plantas vivas" /></dl>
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

/** Lo que conviene podar para arreglarlo: las que se estorban o la que da sombra. */
function pruningFor(d: Diagnosis, plants: readonly PlantState[]): { ids: string[]; label: string } | null {
  const shading = d.kind === 'light-low' && d.data.cause === 'plants'
  if (d.kind !== 'crowding' && !shading) return null
  const ids = plants.filter((p) => (shading ? p.id === d.data.shader : d.plants.includes(p.id)) && canPrune(p)).map((p) => p.id)
  if (!ids.length) return null
  return { ids, label: shading ? 'Podar la que da sombra' : ids.length === 1 ? 'Podar la que no tiene espacio' : `Podar las ${ids.length} que se estorban` }
}

const action = 'h-9 w-fit rounded-md border border-line px-3 font-medium hover:border-muted active:translate-y-px'

function Actions({ diagnosis: d, plants }: { diagnosis: Diagnosis; plants: readonly PlantState[] }) {
  // La poda puede acabar con el diagnóstico y con este botón.
  const root = useFocusReturn<HTMLDivElement>('right')
  const { select, prune } = useEditor.getState()
  const pruning = pruningFor(d, plants)
  if (!d.plants.length) return null
  const cut = (ids: string[]) => {
    prune(ids)
    // Si ya no queda qué podar pero el problema sigue, el botón se va y el foco pasa al de al lado.
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) root.current?.querySelector('button')?.focus()
    })
  }
  return (
    <div ref={root} className="flex flex-wrap gap-2">
      <button type="button" onClick={() => select(d.plants[0]!)} className={action}>
        {d.plants.length === 1 ? 'Ver la planta' : d.kind === 'decomposing' ? 'Ver una de ellas' : 'Ver la más afectada'}
      </button>
      {pruning && <button type="button" onClick={() => cut(pruning.ids)} className={action}>{pruning.label}</button>}
    </div>
  )
}

export function Diagnoses() {
  const { diagnoses, plants, minutes, assessment } = useStudio((s) => s.snapshot)
  const lifeless = isLifeless(plants)
  const summary = lifeless ? null : verdict(diagnoses, plants, assessment)
  return (
    <div className="grid gap-1">
      {lifeless && <Aftermath />}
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
                  <Actions diagnosis={d} plants={plants} />
                </div>
              </details>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
