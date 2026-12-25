import { useEffect } from 'react'
import { useEditor } from '@/state/editor'
import { commitTyping, isDialogOpen, isTextOrRange } from '@/state/keys'
import { useProjects } from '@/state/projects'
import { useStudio } from '@/state/studio'

/** Atajos del editor. Las flechas se tratan en la escena, que conoce la orientación de la cámara. */
export function useEditorKeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const { screen, save } = useProjects.getState()
      if (screen !== 'studio' || isDialogOpen()) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        commitTyping()
        save()
        return
      }
      if (useStudio.getState().observing) return
      const editor = useEditor.getState()
      const { undo, redo } = useStudio.getState()
      const typing = isTextOrRange(e.target) && (e.target as HTMLInputElement).type !== 'range'
      const command = e.ctrlKey || e.metaKey
      const key = e.key.toLowerCase()
      const run = (action: () => void) => {
        e.preventDefault()
        action()
      }
      if (typing) return
      if (command && key === 'z') return run(e.shiftKey ? redo : undo)
      if (command && key === 'y') return run(redo)
      if (command && key === 'd' && editor.selectedId) return run(editor.duplicate)
      if (command || e.altKey) return
      if (key === 'escape') {
        if (editor.draft || editor.tool.kind !== 'select') return run(editor.cancelDraft)
        return run(() => editor.select(null))
      }
      // Sobre un control deslizante, borrar no se refiere a la planta.
      if ((key === 'delete' || key === 'backspace') && editor.selectedId && !isTextOrRange(e.target)) return run(editor.remove)
      if (key === 'enter' && (editor.tool.kind === 'place' || editor.tool.kind === 'water')) {
        // Intro planta o riega, salvo que el foco esté en otro botón: ahí conserva su función.
        const focus = document.activeElement
        const onCard = focus instanceof HTMLElement && focus.dataset.catalog === (editor.tool.kind === 'place' ? editor.tool.variant : 'water')
        if (!onCard && focus !== document.body) return
        // Mantener la tecla no riega: cada dosis es una pulsación.
        run(editor.tool.kind === 'place' ? editor.commitDraft : e.repeat ? () => undefined : editor.water)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
