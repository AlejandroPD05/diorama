import { type RefObject, useLayoutEffect, useRef } from 'react'
import type { Side } from '@/state/layout'

/** Lleva el foco al botón de un panel: siempre está a la vista y dice dónde se está. */
export const focusPanel = (side: Side) => document.querySelector<HTMLElement>(`aside[data-chrome="${side}"] button`)?.focus()

/** Si al desaparecer este trozo de interfaz tenía el foco, lo recoge el panel indicado en vez de perderse. */
export function useFocusReturn<T extends HTMLElement>(side: Side): RefObject<T | null> {
  const ref = useRef<T>(null)
  useLayoutEffect(() => {
    const node = ref.current
    return () => {
      if (node?.contains(document.activeElement)) focusPanel(side)
    }
  }, [side])
  return ref
}
