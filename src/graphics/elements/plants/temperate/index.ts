import type { PlantSpeciesId } from '@/domain/types'
import type { LeafKit } from '../../core/kit'
import type { LeafLook } from '../../core/materials'
import type { PlantBuilder } from '../context'
import { finishedLeaf } from './finish'
import { buildHartstongue } from './hartstongue'
import { HARTSTONGUE_FINISH, hartstongueFrond, hartstongueMaps } from './hartstongueShape'
import { buildIvy } from './ivy'
import { ivyLeaf, ivyMaps } from './ivyShape'
import { buildOxalis } from './oxalis'
import { OXALIS_FINISH, oxalisLeaflet, oxalisMaps } from './oxalisShape'
import { buildSedge } from './sedge'
import { SEDGE_FINISH, sedgeBlade, sedgeMaps } from './sedgeShape'

export type TemperateSpecies = Extract<PlantSpeciesId, 'ivy' | 'oxalis' | 'hartstongue' | 'sedge'>

const finished = (name: TemperateSpecies, look: LeafLook, finish: string): Pick<LeafKit, 'look' | 'material'> => ({
  look, material: (maps, ghost) => finishedLeaf(look, maps, name, ghost, finish),
})

export const TEMPERATE_KITS: Record<TemperateSpecies, LeafKit> = {
  ivy: { geometry: ivyLeaf, maps: ivyMaps, look: {
    fresh: '#6d8f45', mature: '#1a321f', vein: '#a5ba86', veinStrength: 0.62, variegation: '#4a6b3c', variegationStrength: 0.45, back: '#7f936a',
    transmit: [0.45, 0.6, 0.24], roughness: 0.4, clearcoat: 0.3, normalScale: 0.6, wrap: 0.2,
  } },
  oxalis: { geometry: oxalisLeaflet, maps: oxalisMaps, ...finished('oxalis', {
    fresh: '#9ab45f', mature: '#56803b', vein: '#b3c886', veinStrength: 0.4, variegation: '#8ba25c', variegationStrength: 0, back: '#94a673',
    transmit: [0.62, 0.75, 0.32], roughness: 0.58, normalScale: 0.6, wrap: 0.28,
  }, OXALIS_FINISH) },
  hartstongue: { geometry: hartstongueFrond, maps: hartstongueMaps, ...finished('hartstongue', {
    fresh: '#88a84b', mature: '#365f2b', vein: '#8a8a52', veinStrength: 0.7, variegation: '#6f8c46', variegationStrength: 0, back: '#7c9655',
    transmit: [0.65, 0.85, 0.3], roughness: 0.4, clearcoat: 0.35, normalScale: 0.5, wrap: 0.22,
  }, HARTSTONGUE_FINISH) },
  sedge: { geometry: sedgeBlade, maps: sedgeMaps, ...finished('sedge', {
    fresh: '#92ab55', mature: '#4a6d33', vein: '#93a866', veinStrength: 0.45, variegation: '#8ba25c', variegationStrength: 0, back: '#7f985c',
    transmit: [0.65, 0.8, 0.34], roughness: 0.5, normalScale: 0.8, wrap: 0.3,
  }, SEDGE_FINISH) },
}

export const TEMPERATE_BUILDERS: Record<TemperateSpecies, PlantBuilder> = { ivy: buildIvy, oxalis: buildOxalis, hartstongue: buildHartstongue, sedge: buildSedge }
