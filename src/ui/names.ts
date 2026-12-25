import { catalogItem } from '@/domain/catalog'
import { SPECIES } from '@/domain/species'
import type { DioramaElement, PlantSpeciesId } from '@/domain/types'
import type { PlantState } from '@/ecology/types'

export const isSpecies = (id: DioramaElement['variant']): id is PlantSpeciesId => id in SPECIES

export const speciesName = (id: unknown): string | null => (typeof id === 'string' && Object.hasOwn(SPECIES, id) ? SPECIES[id as PlantSpeciesId].name : null)

/** Género y número de cada nombre, para concordar con él. */
const ENDING: Record<DioramaElement['variant'], 'o' | 'a' | 'os' | 'as'> = {
  moss: 'o', fern: 'o', fittonia: 'a', creeper: 'o', broadleaf: 'a', climber: 'o', ivy: 'a', oxalis: 'a', hartstongue: 'a', sedge: 'o',
  cactus: 'o', cereus: 'o', echeveria: 'a', haworthia: 'a', boulder: 'a', slab: 'a', pebbles: 'os', trunk: 'o', branch: 'a', roots: 'as', pond: 'a',
}

/** «Helecho plantado», «Raíces colocadas». */
export function placedText(variant: DioramaElement['variant']): string {
  const { name, category } = catalogItem(variant)
  return `${name} ${category === 'plant' || category === 'moss' ? 'plantad' : 'colocad'}${ENDING[variant]}`
}

const listing = new Intl.ListFormat('es-ES', { type: 'conjunction' })

/** «3 plantas (fittonia y helecho)», «1 planta (musgo)». */
export function plantList(ids: readonly string[], plants: readonly PlantState[]): string {
  const wanted = new Set(ids)
  const names = [...new Set(plants.filter((p) => wanted.has(p.id)).map((p) => SPECIES[p.species].name.toLowerCase()))]
  return `${ids.length} ${ids.length === 1 ? 'planta' : 'plantas'} (${listing.format(names)})`
}
