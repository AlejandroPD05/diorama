import type { RefObject } from 'react'
import { useProjects } from '@/state/projects'
import { useStudio } from '@/state/studio'
import { Icon } from './Icon'
import { QualityButton } from './quality/QualityButton'
import { ProjectName } from './projects/ProjectName'
import { SoundButton } from './SoundButton'
import { SaveIndicator } from './projects/SaveIndicator'

const iconButton = 'grid size-10 place-items-center rounded-md text-ink hover:bg-line disabled:opacity-35 disabled:hover:bg-transparent'

export function TopBar({ onResetCamera, onPhotograph, onOpenProjects, observeButton }: { onResetCamera: () => void; onPhotograph: () => void; onOpenProjects: () => void; observeButton: RefObject<HTMLButtonElement | null> }) {
  const save = useProjects((s) => s.save)
  const theme = useStudio((s) => s.theme)
  const setTheme = useStudio((s) => s.setTheme)
  const canUndo = useStudio((s) => s.canUndo)
  const canRedo = useStudio((s) => s.canRedo)
  const undo = useStudio((s) => s.undo)
  const redo = useStudio((s) => s.redo)
  const setObserving = useStudio((s) => s.setObserving)
  return (
    <header data-chrome="top" className="pointer-events-none flex shrink-0 items-start justify-between max-sm:flex-col max-sm:items-stretch max-sm:rounded-lg max-sm:bg-panel studio:absolute studio:inset-x-0 studio:top-0 studio:z-10 studio:p-4">
      <div className="pointer-events-auto min-w-0 rounded-lg px-4 pt-3 pb-2 short:flex short:items-center short:gap-3 short:py-1.5 max-sm:flex max-sm:items-center max-sm:justify-between max-sm:gap-3 max-sm:px-3 max-sm:pt-1.5 max-sm:pb-0 sm:bg-panel">
        <h1 className="text-[22px] short:sr-only max-sm:sr-only leading-none font-bold tracking-[0.2em]">DIORAMA</h1>
        <ProjectName />
        <SaveIndicator />
      </div>
      <div className="pointer-events-auto flex shrink-0 gap-1 rounded-lg p-1 max-sm:justify-between sm:bg-panel">
        <button type="button" className={iconButton} onClick={onOpenProjects} aria-label="Proyectos" title="Proyectos">
          <Icon name="folder" />
        </button>
        <button type="button" className={iconButton} onClick={save} aria-label="Guardar" aria-keyshortcuts="Control+S" title="Guardar (Ctrl+S)">
          <Icon name="save" />
        </button>
        <button type="button" className={iconButton} disabled={!canUndo} onClick={undo} aria-label="Deshacer" aria-keyshortcuts="Control+Z" title="Deshacer (Ctrl+Z)">
          <Icon name="undo" />
        </button>
        <button type="button" className={iconButton} disabled={!canRedo} onClick={redo} aria-label="Rehacer" aria-keyshortcuts="Control+Shift+Z" title="Rehacer (Ctrl+Mayús+Z)">
          <Icon name="redo" />
        </button>
        <button type="button" className={iconButton} onClick={onResetCamera} aria-label="Restablecer la cámara" title="Restablecer la cámara">
          <Icon name="reset" />
        </button>
        <button type="button" className={`${iconButton} max-sm:hidden`} onClick={onPhotograph} aria-label="Fotografiar" title="Fotografiar">
          <Icon name="camera" />
        </button>
        <SoundButton className={`${iconButton} max-sm:hidden`} />
        <QualityButton className={`${iconButton} max-sm:hidden`} />
        <button type="button" className={iconButton} onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
          aria-label={theme === 'light' ? 'Usar apariencia oscura' : 'Usar apariencia clara'} title={theme === 'light' ? 'Apariencia oscura' : 'Apariencia clara'}>
          <Icon name={theme === 'light' ? 'moon' : 'sun'} />
        </button>
        <button ref={observeButton} type="button" className="flex h-10 items-center gap-2 rounded-md px-3 font-medium hover:bg-line" onClick={() => setObserving(true)}>
          <Icon name="eye" /> <span className="short:sr-only max-sm:sr-only">Observar</span>
        </button>
      </div>
    </header>
  )
}
