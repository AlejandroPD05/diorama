import type { Intersection, Object3D } from 'three'

/** Id del elemento al que pertenece un objeto 3D: sube por los padres hasta encontrar userData.elementId. */
export function elementIdOf(object: Object3D | null): string | null {
  for (let o = object; o; o = o.parent) {
    const id: unknown = o.userData.elementId
    if (typeof id === 'string') return id
  }
  return null
}

/** Primer elemento alcanzado por un rayo (lista ordenada por distancia, como la devuelve Raycaster o R3F). */
export function resolveElementId(hits: readonly Pick<Intersection, 'object'>[]): string | null {
  for (const h of hits) {
    const id = elementIdOf(h.object)
    if (id) return id
  }
  return null
}
