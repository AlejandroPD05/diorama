import type { ReactNode } from 'react'
import { type Side, useLayout } from '@/state/layout'
import { Icon } from './Icon'

export function Section({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="border-t border-line px-5 py-4 first:border-t-0">
      <h3 className="mb-3 scroll-mt-4 font-serif text-[19px] font-medium">{title}</h3>
      {children}
    </section>
  )
}

interface Props {
  side: Side
  title: string
  /** Zona fija entre el título y el contenido que se desplaza. */
  header?: ReactNode
  children: ReactNode
}

/** Panel lateral plegable. En pantallas estrechas, `contents` deja que la rejilla de App ponga la hoja encima de su botón. */
export function Panel({ side, title, header, children }: Props) {
  const open = useLayout((s) => s[side])
  const toggle = useLayout((s) => s.toggle)
  return (
    <aside data-chrome={side} aria-label={title}
      className={`pointer-events-none contents studio:absolute studio:top-30 studio:bottom-32 studio:z-10 studio:flex studio:w-[320px] studio:flex-col ${side === 'left' ? 'studio:left-4 studio:items-start' : 'studio:right-4 studio:items-end'}`}>
      <h2 className="contents">
        <button type="button" aria-expanded={open} onClick={() => toggle(side)}
          className={`pointer-events-auto row-start-2 flex h-11 w-full shrink-0 items-center justify-between px-5 font-bold max-studio:rounded-lg ${side === 'left' ? 'col-start-1' : 'col-start-2'} ${open ? 'bg-ink text-paper studio:rounded-t-lg studio:border-b studio:border-line studio:bg-panel studio:text-ink' : 'bg-panel studio:max-w-44 studio:rounded-lg'}`}>
          {title} <Icon name="chevron" className={`size-4 transition-transform ${open ? 'rotate-90' : side === 'right' ? '-rotate-90 studio:rotate-180' : 'max-studio:-rotate-90'}`} />
        </button>
      </h2>
      {open && (
        <div className="pointer-events-auto col-span-2 row-start-1 flex min-h-0 w-full flex-col overflow-hidden rounded-lg bg-panel max-studio:mx-auto max-studio:max-h-[44dvh] short:block short:max-h-none short:overflow-y-auto short:overscroll-contain max-studio:max-w-[34rem] studio:rounded-t-none">
          {header && <div className="shrink-0 border-b border-line px-4 py-3">{header}</div>}
          <div className="min-h-0 overflow-y-auto overscroll-contain short:overflow-visible">{children}</div>
        </div>
      )}
    </aside>
  )
}
