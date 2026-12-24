import { SPECIES } from '@/domain/species'
import type { PlantSpeciesId } from '@/domain/types'
import type { PlantState } from '@/ecology/types'

export const speciesName = (id: unknown): string | null => (typeof id === 'string' && Object.hasOwn(SPECIES, id) ? SPECIES[id as PlantSpeciesId].name : null)

const listing = new Intl.ListFormat('es-ES', { type: 'conjunction' })

/** «3 plantas (fittonia y helecho)», «1 planta (musgo)». */
export function plantList(ids: readonly string[], plants: readonly PlantState[]): string {
  const wanted = new Set(ids)
  const names = [...new Set(plants.filter((p) => wanted.has(p.id)).map((p) => SPECIES[p.species].name.toLowerCase()))]
  return `${ids.length} ${ids.length === 1 ? 'planta' : 'plantas'} (${listing.format(names)})`
}
