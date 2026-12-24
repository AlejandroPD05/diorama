import { describeFailure, useProjects } from '@/state/projects'

const time = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' })

/** Estado real del último guardado, no una intención. */
export function SaveIndicator() {
  const status = useProjects((s) => s.status)
  const savedAt = useProjects((s) => s.savedAt)
  return (
    <p className={`tabular text-[15px] short:shrink-0 max-sm:shrink-0 ${status === 'failed' ? 'text-clay' : 'text-muted'}`} title="Los cambios se guardan solos; el paso del tiempo, cada diez segundos">
      {status === 'failed' ? 'No se ha podido guardar' : status === 'dirty' ? 'Cambios sin guardar' : savedAt === null ? '' : `Guardado a las ${time.format(savedAt)}`}
    </p>
  )
}

/** Explica por qué no se guarda y qué hacer. Permanece hasta que se resuelve. */
export function SaveFailureNotice() {
  const failure = useProjects((s) => (s.status === 'failed' ? s.failure : null))
  const saveAsCopy = useProjects((s) => s.saveAsCopy)
  if (!failure) return null
  return (
    <div role="alert" className="pointer-events-auto flex flex-wrap items-center gap-x-3 rounded-lg bg-panel px-4 py-2 text-clay">
      {describeFailure(failure)}
      {failure === 'conflict' && <button type="button" onClick={saveAsCopy} className="h-9 font-bold text-ink underline underline-offset-2">Guardar lo mío como copia</button>}
    </div>
  )
}
