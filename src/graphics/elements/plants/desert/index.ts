import type { PlantSpeciesId } from '@/domain/types'
import type { LeafKit } from '../../core/kit'
import type { LeafLook } from '../../core/materials'
import type { PlantBuilder } from '../context'
import { buildCactus } from './cactus'
import { cactusMaps, cactusMaterial, cactusTubercle } from './cactusShape'
import { buildCereus } from './cereus'
import { cereusMaps, cereusMaterial, cereusSegment } from './cereusShape'
import { buildEcheveria } from './echeveria'
import { echeveriaLeaf, echeveriaMaps, echeveriaMaterial } from './echeveriaShape'
import { buildHaworthia } from './haworthia'
import { haworthiaLeaf, haworthiaMaps, haworthiaMaterial } from './haworthiaShape'

export type DesertSpecies = Extract<PlantSpeciesId, 'cactus' | 'cereus' | 'echeveria' | 'haworthia'>

/** Todas llevan material propio; el aspecto común solo describe el tono medio de la especie. */
const look = (fresh: string, mature: string): LeafLook => ({
  fresh, mature, vein: fresh, veinStrength: 0, variegation: fresh, variegationStrength: 0, back: fresh,
  transmit: [0.4, 0.5, 0.25], roughness: 0.6, normalScale: 0.5,
})

export const DESERT_KITS: Record<DesertSpecies, LeafKit> = {
  cactus: { geometry: cactusTubercle, maps: cactusMaps, look: look('#86a068', '#4d7044'), material: cactusMaterial },
  cereus: { geometry: cereusSegment, maps: cereusMaps, look: look('#94b476', '#527d69'), material: cereusMaterial },
  echeveria: { geometry: echeveriaLeaf, maps: echeveriaMaps, look: look('#a3bb9f', '#7f9d8b'), material: echeveriaMaterial },
  haworthia: { geometry: haworthiaLeaf, maps: haworthiaMaps, look: look('#66854f', '#3c5c37'), material: haworthiaMaterial },
}
export const DESERT_BUILDERS: Record<DesertSpecies, PlantBuilder> = {
  cactus: buildCactus, cereus: buildCereus, echeveria: buildEcheveria, haworthia: buildHaworthia,
}
