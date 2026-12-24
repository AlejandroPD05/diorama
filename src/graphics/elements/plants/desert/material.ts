import { Color, DoubleSide, MeshPhysicalMaterial, Vector2, type IUniform } from 'three'
import { FLORA_FRAGMENT_PARS, TRANSLUCENT_LIGHTING } from '../../core/glsl'
import { applyGhost, floraClock, GHOST_FRAGMENT, ghostUniforms, patchVertex, replaceAll, type GhostTint } from '../../core/materials'
import type { LeafMaps } from '../../core/textures'

export interface SucculentLook {
  name: string
  /** Colores de la especie, disponibles en `color` como uniformes con ese nombre. */
  palette: Record<string, string>
  /**
   * GLSL que asigna `flesh` (color), `rough`, `mapUv` (dónde leer el relieve), `relief` (0–1, cuánto se aplica)
   * y, para espinas y lana, `bristle` = 1: su normal es la del modelo por las dos caras.
   */
  color: string
  normalScale: number
  transmit: [number, number, number]
  wrap?: number
}

/**
 * Carne de suculenta: cuerpo cerrado, cera mate que aclara de canto y varias partes (epidermis, espina, lana)
 * en una misma geometría, distinguidas por la parte entera de uv.x.
 */
export function succulentMaterial(look: SucculentLook, maps: LeafMaps, ghost: GhostTint): MeshPhysicalMaterial {
  const m = new MeshPhysicalMaterial({
    color: '#ffffff', roughness: 0.6, metalness: 0, side: DoubleSide, normalMap: maps.normal,
    normalScale: new Vector2(look.normalScale, look.normalScale), specularIntensity: 0.7,
  })
  const palette = Object.entries(look.palette)
  const uniforms: Record<string, IUniform> = {
    ...floraClock, ...ghostUniforms(ghost), uLeafMask: { value: maps.mask },
    uTransmit: { value: new Color(...look.transmit) }, uWrap: { value: look.wrap ?? 0.25 },
    ...Object.fromEntries(palette.map(([key, value]) => [key, { value: new Color(value) }])),
  }
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    patchVertex(shader, 'FLORA_LEAF')
    shader.fragmentShader = replaceAll(shader.fragmentShader, [
      ['#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${TRANSLUCENT_LIGHTING}`],
      ['#include <common>', `#include <common>\n${FLORA_FRAGMENT_PARS}\nuniform sampler2D uLeafMask; ${palette.map(([key]) => `uniform vec3 ${key};`).join(' ')}`],
      ['#include <color_fragment>', /* glsl */ `
        vec3 flesh = vec3(0.0);
        float rough = 0.6;
        float relief = 1.0;
        float bristle = 0.0;
        vec2 mapUv = vFlora.xy;
        float graze = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition)));
        ${look.color}
        diffuseColor.rgb = flesh * mix(0.2, 1.0, vTone.w);`],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rough, 0.05, 1.0);'],
      ['#include <normal_fragment_maps>', /* glsl */ `
        vec3 mapN = texture2D(normalMap, mapUv).xyz * 2.0 - 1.0;
        mapN.xy *= normalScale * relief;
        normal = bristle > 0.5 ? normalize(vNormal) : normalize(tbn * mapN);`],
      ['#include <tonemapping_fragment>', GHOST_FRAGMENT],
    ])
  }
  m.customProgramCacheKey = () => `flora-${look.name}`
  m.name = `leaf-${look.name}`
  applyGhost(m, ghost)
  return m
}
