import type { MeshPhysicalMaterial } from 'three'
import type { InstanceSink } from '../../core/pool'
import { leafMaterial, type GhostTint, type LeafLook } from '../../core/materials'
import type { LeafMaps } from '../../core/textures'

const AFTER_COLOR = '#include <alphamap_fragment>'

/**
 * Material de hoja común con un remate propio de la especie. El fragmento se ejecuta con el color ya resuelto y
 * tiene a la vista leafMask, leafUv, vein, mottle, necrosis, isStem y floraThin.
 */
export function finishedLeaf(look: LeafLook, maps: LeafMaps, name: string, ghost: GhostTint, finish: string): MeshPhysicalMaterial {
  const m = leafMaterial(look, maps, `leaf-${name}`, ghost)
  const compile = m.onBeforeCompile.bind(m)
  m.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer)
    if (!shader.fragmentShader.includes(AFTER_COLOR)) throw new Error(`Falta el bloque de shader ${AFTER_COLOR}`)
    shader.fragmentShader = shader.fragmentShader.replace(AFTER_COLOR, `${finish}\n${AFTER_COLOR}`)
  }
  m.customProgramCacheKey = () => `flora-leaf-${name}`
  return m
}

/**
 * Retoca el último tallo emitido sin el recorte a 0–1. El material de tallos solo mezcla verde y leño: pasarse de 1
 * en esa mezcla resta el verde y lo deja granate; la luz extra compensa lo que se oscurece.
 */
export function tintStem(sink: InstanceSink, woody: number, light: number): void {
  const o = (sink.count - 1) * 4
  if (o < 0) return
  const tone = sink.arrays[2]!
  tone[o + 2] = woody
  tone[o + 3] = light
}
