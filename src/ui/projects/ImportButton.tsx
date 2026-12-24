import { type ReactNode, useRef } from 'react'
import { useProjects } from '@/state/projects'
import { Icon } from '../Icon'

/** Abre un proyecto guardado como archivo. Se añade a los demás: nunca sustituye a ninguno. */
export function ImportButton({ className, onOpened, children }: { className: string; onOpened?: () => void; children: ReactNode }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <input ref={input} type="file" accept=".json,application/json" hidden data-import
        onChange={(e) => {
          const file = e.target.files?.[0]
          // Así elegir dos veces el mismo archivo vuelve a avisar.
          e.target.value = ''
          if (file) void useProjects.getState().importFile(file).then((opened) => opened && onOpened?.())
        }} />
      <button type="button" className={className} onClick={() => input.current?.click()}><Icon name="open" className="size-4.5" /> {children}</button>
    </>
  )
}
