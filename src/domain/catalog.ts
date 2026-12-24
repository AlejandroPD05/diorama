import { dislikesHumidAir, SPECIES } from './species'
import type { DioramaElement, ElementCategory, PlantSpeciesId, SubstrateMaterial } from './types'

/** Un modelo que se puede colocar. Los recipientes y sustratos no son elementos: configuran el diseño. */
export interface CatalogItem {
  id: DioramaElement['variant']
  category: ElementCategory
  name: string
  detail: string
}

const plant = (id: PlantSpeciesId): CatalogItem => ({ id, category: id === 'moss' ? 'moss' : 'plant', name: SPECIES[id].name, detail: SPECIES[id].description })

export const CATALOG: readonly CatalogItem[] = [
  plant('fern'), plant('fittonia'), plant('creeper'), plant('broadleaf'), plant('climber'),
  plant('ivy'), plant('oxalis'), plant('hartstongue'), plant('sedge'),
  plant('cactus'), plant('cereus'), plant('echeveria'), plant('haworthia'), plant('moss'),
  { id: 'boulder', category: 'rock', name: 'Roca', detail: 'Bloque redondeado. Da sombra a su alrededor.' },
  { id: 'slab', category: 'rock', name: 'Laja', detail: 'Piedra plana y estratificada. Buena para formar terrazas.' },
  { id: 'pebbles', category: 'rock', name: 'Cantos rodados', detail: 'Grupo de piedras pequeñas que sigue el relieve.' },
  { id: 'trunk', category: 'wood', name: 'Tronco', detail: 'Tronco caído. Aporta materia orgánica al suelo.' },
  { id: 'branch', category: 'wood', name: 'Rama', detail: 'Madera seca bifurcada, de perfil ligero.' },
  { id: 'roots', category: 'wood', name: 'Raíces', detail: 'Maraña de raíces que se hunde en el sustrato.' },
  { id: 'pond', category: 'water', name: 'Charca', detail: 'Excava una hondonada y la llena. Humedece el aire.' },
]

const BY_ID = new Map(CATALOG.map((i) => [i.id, i]))
export const catalogItem = (id: DioramaElement['variant']): CatalogItem => BY_ID.get(id)!

export const CATEGORY_NAME: Record<ElementCategory, string> = {
  plant: 'Planta', moss: 'Musgo', rock: 'Roca', wood: 'Madera', water: 'Agua',
}

export const SUBSTRATES: Record<SubstrateMaterial, { name: string; detail: string }> = {
  gravel: { name: 'Grava', detail: 'Drena y guarda el agua sobrante lejos de las raíces.' },
  sand: { name: 'Arena', detail: 'Separa capas y deja pasar el agua. Retiene poco.' },
  organic: { name: 'Mantillo', detail: 'Materia orgánica: retiene agua y alimenta.' },
  soil: { name: 'Tierra', detail: 'Equilibrio entre retención, aire y nutrientes.' },
}

export type PlantTrait = 'low-light' | 'bright' | 'drought' | 'dry-air' | 'cool' | 'tall'
export const TRAIT_NAME: Record<PlantTrait, string> = {
  'low-light': 'Poca luz', bright: 'Mucha luz', drought: 'Suelo más seco', 'dry-air': 'Aire seco', cool: 'Clima fresco', tall: 'Porte alto',
}

/** Rasgos deducidos de los parámetros ecológicos, no etiquetas puestas a mano. */
export function traitsOf(id: PlantSpeciesId): PlantTrait[] {
  const s = SPECIES[id]
  const traits: PlantTrait[] = []
  if (s.light[1] <= 0.22) traits.push('low-light')
  if (s.light[2] >= 0.9) traits.push('bright')
  if (s.soilMoisture[1] <= 0.35) traits.push('drought')
  if (dislikesHumidAir(s)) traits.push('dry-air')
  if (s.temperature[1] <= 8) traits.push('cool')
  if (s.maxHeight >= 1) traits.push('tall')
  return traits
}

const fold = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/** Todas las palabras de la búsqueda deben aparecer, sin distinguir tildes ni mayúsculas. */
export const matches = (query: string, ...texts: string[]): boolean => {
  const haystack = fold(texts.join(' '))
  return fold(query).split(/\s+/).every((w) => haystack.includes(w))
}
