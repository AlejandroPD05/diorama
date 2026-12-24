import { useState } from 'react'
import { MAX_NAME, useProjects } from '@/state/projects'
import { useStudio } from '@/state/studio'

/** Nombre del proyecto, editable en su sitio. */
export function ProjectName() {
  const name = useStudio((s) => s.projectName)
  const [text, setText] = useState<string | null>(null)
  const commit = () => {
    const { current, rename } = useProjects.getState()
    if (text !== null && current) rename(current.id, text)
    setText(null)
  }
  return (
    <input type="text" aria-label="Nombre del proyecto" title="Cambiar el nombre" maxLength={MAX_NAME} value={text ?? name}
      onChange={(e) => setText(e.target.value)} onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        else if (e.key === 'Escape') {
          e.stopPropagation()
          setText(null)
        }
      }}
      className="-mx-1.5 mt-1 block w-56 min-w-0 short:mt-0 short:shrink max-sm:mt-0 max-sm:grow rounded border border-transparent bg-transparent px-1.5 font-serif text-[17px] text-ellipsis italic hover:border-line focus:border-muted" />
  )
}
