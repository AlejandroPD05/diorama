import { create } from 'zustand'
import { type Tool, useEditor } from './editor'

export type Side = 'left' | 'right'

/** Sin sitio para dos paneles laterales, son hojas que suben desde abajo, de una en una. Es lo contrario de `studio` en styles.css. */
const COMPACT = window.matchMedia('(width < 900px) or (height < 560px) or ((width < 1200px) and (orientation: portrait))')

interface LayoutState {
  compact: boolean
  left: boolean
  right: boolean
  show(side: Side): void
  toggle(side: Side): void
}

const both = (open: boolean) => ({ left: open, right: open })

/** ¿Hay una hoja abierta tapando parte de la escena? */
export const hasSheet = (s: LayoutState) => s.compact && (s.left || s.right)

export const useLayout = create<LayoutState>()((set, get) => ({
  compact: COMPACT.matches,
  ...both(!COMPACT.matches),
  show: (side) => set(get().compact ? { ...both(false), [side]: true } : { [side]: true }),
  toggle: (side) => (get()[side] ? set({ [side]: false }) : get().show(side)),
}))

COMPACT.addEventListener('change', () => useLayout.setState({ compact: COMPACT.matches, ...both(!COMPACT.matches) }))

/** Cambiar solo el radio del pincel no es elegir otra herramienta. */
const identity = (t: Tool) => (t.kind === 'place' ? t.variant : t.kind === 'sculpt' ? t.direction : t.kind)

useEditor.subscribe((s, before) => {
  const { compact, show } = useLayout.getState()
  if (compact) {
    // Colocar, modelar o regar se hace sobre la escena: la hoja estorbaría.
    if (identity(s.tool) !== identity(before.tool) && s.tool.kind !== 'select') useLayout.setState(both(false))
  } else if (s.selectedId && s.selectedId !== before.selectedId) show('right')
})
