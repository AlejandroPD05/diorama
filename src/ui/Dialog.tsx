import { type ReactNode, useEffect, useRef } from 'react'
import { Icon } from './Icon'

interface Props {
  title: string
  /** Botones junto al de cerrar. */
  actions?: ReactNode
  className?: string
  onClose: () => void
  children: ReactNode
}

/** Diálogo modal nativo: Esc, foco atrapado y cierre al pulsar fuera. */
export function Dialog({ title, actions, className = 'w-[640px]', onClose, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  /** Un clic que empieza dentro (al seleccionar texto) y termina fuera no debe cerrar. */
  const pressedOutside = useRef(false)
  useEffect(() => dialog.current?.showModal(), [])
  return (
    <dialog ref={dialog} aria-label={title} onClose={onClose}
      onPointerDown={(e) => {
        pressedOutside.current = e.target === e.currentTarget
      }}
      onClick={(e) => pressedOutside.current && e.target === e.currentTarget && e.currentTarget.close()}
      className={`m-auto max-w-[calc(100vw-2rem)] rounded-lg bg-paper p-0 text-ink ${className}`}>
      <div className="flex max-h-[inherit] flex-col">
        <header className="flex shrink-0 items-center gap-2 border-b border-line py-3 pr-3 pl-5">
          <h2 tabIndex={-1} className="grow font-serif text-2xl font-medium">{title}</h2>
          {actions}
          <button type="button" className="grid size-10 shrink-0 place-items-center rounded-md hover:bg-line" onClick={() => dialog.current?.close()} aria-label="Cerrar"><Icon name="close" /></button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
