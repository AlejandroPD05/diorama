import { useEffect, useRef, useState } from 'react'
import { CONTAINERS } from '@/domain/containers'
import { isPlant } from '@/domain/types'
import { fileName } from '@/persistence/file'
import type { Project } from '@/persistence/project'
import type { ProjectEntry } from '@/persistence/store'
import { MAX_NAME, useProjects } from '@/state/projects'
import { ContainerShape } from '../ContainerShape'
import { Dialog } from '../Dialog'
import { download } from '../download'
import { dayNumber } from '../format'
import { Icon } from '../Icon'
import { restartEffect } from '../restart'
import { ImportButton } from './ImportButton'

const date = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const iconButton = 'grid size-10 shrink-0 place-items-center rounded-md hover:bg-line'
const button = 'flex h-10 items-center gap-2 rounded-md border border-line px-3 font-medium hover:border-muted active:translate-y-px'

function describe(p: Project) {
  const plants = p.design.elements.filter(isPlant).length
  return `${CONTAINERS[p.design.container].name}, día ${dayNumber(p.eco.minutes)}, ${plants} ${plants === 1 ? 'planta' : 'plantas'}`
}

type Pending = { kind: 'remove' | 'restart'; id: string }

function Row({ entry, current, pending, onAsk, onRefocus, onClose }: { entry: ProjectEntry; current: boolean; pending: Pending['kind'] | null; onAsk: (p: Pending | null) => void; onRefocus: (action: string) => void; onClose: () => void }) {
  const { open, duplicate, exportFile, shareLink, rename, remove, restart } = useProjects.getState()
  const [name, setName] = useState<string | null>(null)
  const [link, setLink] = useState<{ url: string; copied: boolean } | null>(null)
  const { id, project } = entry
  const title = project?.name ?? 'Proyecto ilegible'

  if (pending) {
    const removing = pending === 'remove'
    return (
      <li className="grid gap-3 border-t border-line px-5 py-4 first:border-t-0">
        <p>
          {removing ? <>¿Eliminar <strong>{title}</strong>? No se puede deshacer.</> : <>¿Reiniciar <strong>{title}</strong>? {restartEffect(project?.start)}</>}
        </p>
        <div className="flex gap-2">
          <button type="button" autoFocus className={button} onClick={() => { onAsk(null); onRefocus(pending) }}>Cancelar</button>
          <button type="button" className={`${button} text-clay`}
            onClick={() => {
              onAsk(null)
              if (removing) {
                remove(id)
                onRefocus(pending)
              } else {
                restart()
                onClose()
              }
            }}>
            {removing ? 'Eliminar' : 'Reiniciar'}
          </button>
        </div>
      </li>
    )
  }
  const save = () => {
    const file = exportFile(id)
    if (file) download(fileName(file.name), new Blob([file.content], { type: 'application/json' }))
  }
  const share = async () => {
    const url = await shareLink(id)
    if (!url) return
    const copied = await navigator.clipboard.writeText(url).then(() => true, () => false)
    setLink({ url, copied })
  }
  const commit = () => {
    if (name !== null) rename(id, name)
    setName(null)
  }
  return (
    <li data-project={id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line px-5 py-3 first:border-t-0">
      {project?.thumbnail
        ? <img src={project.thumbnail} alt="" width={88} height={66} className="h-[66px] w-[88px] shrink-0 rounded object-cover" />
        : <span className="grid h-[66px] w-[88px] shrink-0 place-items-center rounded bg-sage/20">{project && <ContainerShape kind={project.design.container} className="h-12" />}</span>}
      <div className="min-w-0 grow basis-32">
        {name !== null ? (
          <input type="text" autoFocus aria-label="Nombre nuevo" maxLength={MAX_NAME} value={name} onChange={(e) => setName(e.target.value)} onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                commit()
                onRefocus('rename')
              } else if (e.key === 'Escape') {
                e.preventDefault()
                setName(null)
                onRefocus('rename')
              }
            }}
            className="h-9 w-full rounded border border-muted bg-transparent px-2 font-bold" />
        ) : (
          <p className="truncate font-bold">{title}</p>
        )}
        {project
          ? <p className="truncate text-[15px] text-muted">{current ? 'Abierto ahora' : date.format(project.updatedAt)}. {describe(project)}</p>
          : <p className="text-[15px] text-clay">{entry.failure === 'newer' ? 'Es de una versión más reciente de DIORAMA.' : 'El archivo está dañado.'}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-1 max-sm:w-full max-sm:justify-end">
        {project && !current && <button type="button" className={button} aria-label={`Abrir ${title}`} onClick={() => open(id) && onClose()}>Abrir</button>}
        {project && current && <button type="button" data-action="restart" className={iconButton} onClick={() => onAsk({ kind: 'restart', id })} aria-label={`Reiniciar ${title}`} title="Reiniciar"><Icon name="restart" /></button>}
        {project && (
          <>
            <button type="button" data-action="rename" className={iconButton} onClick={() => setName(project.name)} aria-label={`Cambiar el nombre de ${title}`} title="Cambiar el nombre"><Icon name="pencil" /></button>
            <button type="button" className={iconButton} onClick={() => duplicate(id)} aria-label={`Duplicar ${title}`} title="Duplicar"><Icon name="copy" /></button>
            <button type="button" className={iconButton} onClick={save} aria-label={`Descargar ${title}`} title="Descargar como archivo"><Icon name="download" /></button>
            <button type="button" className={iconButton} onClick={() => void share()} aria-label={`Compartir ${title} con un enlace`} title="Compartir con un enlace"><Icon name="link" /></button>
          </>
        )}
        <button type="button" data-action="remove" className={iconButton} onClick={() => onAsk({ kind: 'remove', id })} aria-label={`Eliminar ${title}`} title="Eliminar"><Icon name="trash" /></button>
      </div>
      {link && (
        <div className="basis-full">
          <p role="status" className="text-[15px]">{link.copied ? 'Enlace copiado.' : 'Copia este enlace.'} Quien lo abra tendrá este terrario desde su primer día; tu historial no viaja con él.</p>
          <input type="text" readOnly aria-label="Enlace para compartir" value={link.url} onFocus={(e) => e.currentTarget.select()} className="mt-1 h-9 w-full rounded border border-line bg-transparent px-2 text-[15px] text-muted" />
        </div>
      )}
    </li>
  )
}

/** Cada cuánto se prueba a tomar la miniatura (ms), y cuántas veces. */
const THUMBNAIL = { every: 250, tries: 20 }

export function ProjectsDialog({ onClose }: { onClose: () => void }) {
  const body = useRef<HTMLDivElement>(null)
  const entries = useProjects((s) => s.entries)
  const problem = useProjects((s) => s.problem)
  const failed = useProjects((s) => s.status === 'failed')
  const currentId = useProjects((s) => s.current?.id)
  const { refreshEntries, refreshThumbnail, goHome } = useProjects.getState()
  const [pending, setPending] = useState<Pending | null>(null)
  /** Cierra el diálogo nativo, que devuelve el foco a donde estaba, y él avisa con `onClose`. */
  const close = () => body.current?.closest('dialog')?.close()
  /** Tras quitar el control enfocado, el foco vuelve al botón que abrió la acción o, si ya no está, al título. */
  const refocus = (id: string, action: string) => requestAnimationFrame(() => {
    const target = body.current?.querySelector<HTMLElement>(`[data-project="${CSS.escape(id)}"] [data-action="${action}"]`) ?? body.current?.closest('dialog')?.querySelector('h2')
    target?.focus()
  })

  useEffect(() => {
    refreshEntries()
    // La lista sale al momento. La miniatura espera a que haya una imagen del terrario tal como está.
    let tries = 0
    const timer = setInterval(() => {
      if (refreshThumbnail() || ++tries >= THUMBNAIL.tries) clearInterval(timer)
    }, THUMBNAIL.every)
    return () => clearInterval(timer)
  }, [refreshEntries, refreshThumbnail])

  const leave = (discard: boolean) => {
    goHome(discard)
    if (useProjects.getState().screen === 'welcome') close()
  }
  return (
    <Dialog title="Proyectos" className="max-h-[min(76vh,720px)] w-[640px]" onClose={onClose}
      actions={
        <>
          <ImportButton className={button} onOpened={close}><span className="max-sm:sr-only">Importar</span></ImportButton>
          {currentId && <button type="button" className={button} onClick={() => leave(false)}><Icon name="plus" className="size-4.5" /> <span className="max-sm:sr-only">Nuevo</span></button>}
        </>
      }>
      <div ref={body} className="flex min-h-0 flex-col">
        {problem && (
          <div role="alert" className="shrink-0 border-b border-line px-5 py-3 text-clay">
            <p>{problem}</p>
            {failed && currentId && <button type="button" className="h-9 font-bold underline underline-offset-2" onClick={() => leave(true)}>Cerrar el proyecto sin guardar</button>}
          </div>
        )}
        {entries.length
          ? <ul className="overflow-y-auto overscroll-contain">{entries.map((e) => (
              <Row key={e.id} entry={e} current={e.id === currentId} pending={pending?.id === e.id ? pending.kind : null} onAsk={setPending} onRefocus={(action) => refocus(e.id, action)} onClose={close} />
            ))}</ul>
          : <p className="px-5 py-8 text-muted">Aún no hay proyectos guardados en este navegador.</p>}
        <p className="shrink-0 border-t border-line px-5 py-3 text-[15px] text-muted">Se guardan en este navegador. Si borras sus datos, se pierden: descarga los que quieras conservar.</p>
      </div>
    </Dialog>
  )
}
