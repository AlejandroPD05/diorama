import type { BufferGeometry, Material, Texture } from 'three'
import type { PlantSpeciesId } from '@/domain/types'
import { DESERT_KITS } from '../plants/desert'
import { TEMPERATE_KITS } from '../plants/temperate'
import { sharedResource } from './cache'
import type { LeafKit } from './kit'
import { creeperLeaf, fernFrond, fittoniaLeaf, litterLeaf, mossTuft, mushroomGeometry, peperomiaLeaf, stemTube, syngoniumLeaf } from './leafGeometry'
import { floraDepthMaterial, fungusMaterial, leafMaterial, mossMatMaterial, mossMaterial, stemMaterial, type GhostTint, type LeafLook } from './materials'
import { createNoise3, creeperMaps, fittoniaMaps, mossFrondTexture, peperomiaMaps, pinnaMaps, syngoniumMaps, type LeafMaps } from './textures'

export type LeafySpecies = Exclude<PlantSpeciesId, 'moss'>

/** Paletas en sRGB. Verdes de salvia a bosque: nada satura por encima de lo que da una hoja fotografiada. */
const KITS: Record<LeafySpecies, LeafKit> = {
  fern: { geometry: fernFrond, maps: pinnaMaps, look: {
    fresh: '#82954f', mature: '#435c33', vein: '#7c9450', veinStrength: 0.35, variegation: '#6f8c46', variegationStrength: 0, back: '#6d8450',
    transmit: [0.72, 0.82, 0.4], roughness: 0.58, normalScale: 0.5, wrap: 0.3,
  } },
  fittonia: { geometry: fittoniaLeaf, maps: fittoniaMaps, look: {
    fresh: '#557843', mature: '#24452a', vein: '#e2c0ba', veinStrength: 0.88, variegation: '#6b8058', variegationStrength: 0.18, back: '#80936c',
    transmit: [0.7, 0.85, 0.4], roughness: 0.55, normalScale: 0.85,
  } },
  creeper: { geometry: creeperLeaf, maps: creeperMaps, look: {
    fresh: '#7b9152', mature: '#3a5433', vein: '#7f9760', veinStrength: 0.26, variegation: '#6f8c46', variegationStrength: 0, back: '#74895a',
    transmit: [0.62, 0.72, 0.38], roughness: 0.5, normalScale: 0.8,
  } },
  broadleaf: { geometry: peperomiaLeaf, maps: peperomiaMaps, look: {
    fresh: '#647f4a', mature: '#2b472c', vein: '#7d9660', veinStrength: 0.35, variegation: '#8ba25c', variegationStrength: 0.3, back: '#8a9c69',
    transmit: [0.4, 0.55, 0.18], roughness: 0.44, clearcoat: 0.32, normalScale: 0.55, wrap: 0.18,
  } },
  climber: { geometry: syngoniumLeaf, maps: syngoniumMaps, look: {
    fresh: '#9db574', mature: '#4c7340', vein: '#dbe2bd', veinStrength: 0.55, variegation: '#bccda0', variegationStrength: 0.75, back: '#93a97a',
    transmit: [0.7, 0.8, 0.46], roughness: 0.52, normalScale: 0.7, wrap: 0.3,
  } },
  ...TEMPERATE_KITS, ...DESERT_KITS,
}

const LITTER_LOOK: LeafLook = {
  fresh: '#78603f', mature: '#49341f', vein: '#8d7350', veinStrength: 0.4, variegation: '#a07b45', variegationStrength: 0, back: '#7d5f3f',
  transmit: [0.3, 0.22, 0.12], roughness: 0.82, normalScale: 0.9,
}

/** Restos de crasas y cactus: secos y descoloridos por el sol. */
const STRAW_LOOK: LeafLook = { ...LITTER_LOOK, fresh: '#c4a97c', mature: '#9a7f58', vein: '#d2bb92', back: '#b89d72' }

export interface FloraResources {
  noise: ReturnType<typeof createNoise3>
  mossTexture: Texture
  /** Se preparan al usarse por primera vez: una especie que no está en el terrario no cuesta nada. */
  maps: (id: LeafySpecies) => LeafMaps
  leaf: (id: LeafySpecies) => BufferGeometry
  made: { maps: Map<LeafySpecies, LeafMaps>; leaf: Map<LeafySpecies, BufferGeometry> }
  tuft: BufferGeometry
  stem: BufferGeometry
  litter: BufferGeometry
  mushroom: BufferGeometry
  leafDepth: Material
  stemDepth: Material
  fungusDepth: Material
}

function once<K, V>(made: Map<K, V>, id: K, make: () => V): V {
  let value = made.get(id)
  if (value === undefined) made.set(id, (value = make()))
  return value
}

export const floraResources = sharedResource<FloraResources>(
  () => {
    const made: FloraResources['made'] = { maps: new Map(), leaf: new Map() }
    return {
      noise: createNoise3(),
      mossTexture: mossFrondTexture(),
      made,
      maps: (id) => once(made.maps, id, KITS[id].maps),
      leaf: (id) => once(made.leaf, id, KITS[id].geometry),
      tuft: mossTuft(),
      stem: stemTube(),
      litter: litterLeaf(),
      mushroom: mushroomGeometry(),
      leafDepth: floraDepthMaterial('FLORA_LEAF'),
      stemDepth: floraDepthMaterial('FLORA_STEM'),
      fungusDepth: floraDepthMaterial('FLORA_FUNGUS'),
    }
  },
  (r) => {
    r.noise.dispose()
    r.mossTexture.dispose()
    for (const m of r.made.maps.values()) {
      m.mask.dispose()
      m.normal.dispose()
    }
    for (const g of [...r.made.leaf.values(), r.tuft, r.stem, r.litter, r.mushroom]) g.dispose()
    for (const m of [r.leafDepth, r.stemDepth, r.fungusDepth]) m.dispose()
  },
)

export const createLeafMaterial = (r: FloraResources, id: LeafySpecies, ghost: GhostTint = null) =>
  KITS[id].material?.(r.maps(id), ghost) ?? leafMaterial(KITS[id].look, r.maps(id), `leaf-${id}`, ghost)
export const createLitterMaterial = (r: FloraResources, arid = false) => leafMaterial(arid ? STRAW_LOOK : LITTER_LOOK, r.maps('creeper'), 'leaf-litter')
export const createStemMaterial = (r: FloraResources, ghost: GhostTint = null) => stemMaterial(r.noise, ghost)
export const createMossMaterial = (r: FloraResources, ghost: GhostTint = null) => mossMaterial(r.noise, r.mossTexture, ghost)
export const createMatMaterial = (r: FloraResources, ghost: GhostTint = null) => mossMatMaterial(r.noise, ghost)
export const createFungusMaterial = (r: FloraResources) => fungusMaterial(r.noise)
