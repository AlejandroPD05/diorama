import type { BufferGeometry, MeshStandardMaterial } from 'three'
import type { GhostTint, LeafLook } from './materials'
import type { LeafMaps } from './textures'

/** Lo que distingue a la hoja (o al cuerpo) de una especie. Geometría y mapas se crean la primera vez que hace falta. */
export interface LeafKit {
  geometry: () => BufferGeometry
  maps: () => LeafMaps
  look: LeafLook
  /** Solo si el material de hoja común no basta, como en el cuerpo de un cactus. */
  material?: (maps: LeafMaps, ghost: GhostTint) => MeshStandardMaterial
}
