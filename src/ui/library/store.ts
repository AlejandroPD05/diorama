import { create } from 'zustand'
import { useLayout } from '@/state/layout'

export const CATEGORIES = [
  { id: 'container', name: 'Recipientes' }, { id: 'plant', name: 'Plantas' }, { id: 'moss', name: 'Musgos' }, { id: 'rock', name: 'Rocas' },
  { id: 'wood', name: 'Madera y raíces' }, { id: 'substrate', name: 'Sustratos' }, { id: 'water', name: 'Agua' },
] as const
export type CategoryId = (typeof CATEGORIES)[number]['id']

interface LibraryState {
  query: string
  category: CategoryId | null
  /** Abre la biblioteca en una categoría, sin búsqueda que la esconda. */
  show(category: CategoryId): void
}

/** Fuera del componente para que la guía pueda llevar al usuario a una categoría. */
export const useLibrary = create<LibraryState>()((set) => ({
  query: '',
  category: null,
  show: (category) => {
    set({ query: '', category })
    useLayout.getState().show('left')
  },
}))
