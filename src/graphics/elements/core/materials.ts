import {
  Color, DoubleSide, FrontSide, MeshDepthMaterial, MeshPhysicalMaterial, MeshStandardMaterial, RGBADepthPacking, Vector2,
  type Data3DTexture, type IUniform, type Material, type Texture, type WebGLProgramParametersWithUniforms,
} from 'three'
import {
  FLORA_BEGIN_NORMAL, FLORA_BEGIN_VERTEX, FLORA_BEGIN_VERTEX_DEPTH, FLORA_FRAGMENT_PARS, FLORA_PROJECT, FLORA_VERTEX_PARS,
  FLORA_WORLDPOS, NOISE3_PARS, TRANSLUCENT_LIGHTING,
} from './glsl'
import type { LeafMaps } from './textures'

/** Uniformes globales de movimiento: un solo objeto para todos los materiales. */
export const floraClock = { uTime: { value: 0 }, uSway: { value: 1 } }

/** Avanza la brisa. Varias llamadas en el mismo fotograma son inocuas. */
export function setFloraTime(seconds: number): void {
  floraClock.uTime.value = seconds
}

/** 0 detiene el balanceo (por ejemplo, con movimiento reducido); 1 es la brisa normal. */
export function setFloraSway(amount: number): void {
  floraClock.uSway.value = amount
}

/** Tinte de una previsualización: el objeto se comparte entre sus materiales, así cambiarlo no recompila nada. */
export type GhostTint = { uGhost: IUniform<Color>; uGhostAmount: IUniform<number> } | null
const GHOST_COLORS = { valid: new Color('#b9d3a6'), invalid: new Color('#c4684e') }

type Kind = 'FLORA_LEAF' | 'FLORA_STEM' | 'FLORA_FUNGUS'

export const replaceAll = (source: string, pairs: [string, string][]) => pairs.reduce((s, [from, to]) => {
  if (!s.includes(from)) throw new Error(`Falta el bloque de shader ${from}`)
  return s.replace(from, to)
}, source)

export function patchVertex(shader: WebGLProgramParametersWithUniforms, kind: Kind): void {
  shader.vertexShader = `#define ${kind}\n` + replaceAll(shader.vertexShader, [
    ['#include <common>', `#include <common>\n${FLORA_VERTEX_PARS}`],
    ['#include <beginnormal_vertex>', FLORA_BEGIN_NORMAL],
    ['#include <begin_vertex>', FLORA_BEGIN_VERTEX],
    ['#include <project_vertex>', FLORA_PROJECT],
    ['#include <worldpos_vertex>', FLORA_WORLDPOS],
  ])
}

export const GHOST_FRAGMENT = 'gl_FragColor.rgb = mix(gl_FragColor.rgb, uGhost, uGhostAmount);\n#include <tonemapping_fragment>'

export function applyGhost(material: Material, ghost: GhostTint): void {
  if (!ghost) return
  material.transparent = true
  material.opacity = 0.62
  // Sin esto, three dibuja las dos caras por separado y duplica los programas.
  material.forceSinglePass = true
}

export const createGhostTint = () => ({ uGhost: { value: GHOST_COLORS.valid }, uGhostAmount: { value: 0.45 } })

export function tintGhost(ghost: GhostTint, valid: boolean): void {
  if (!ghost) return
  ghost.uGhost.value = valid ? GHOST_COLORS.valid : GHOST_COLORS.invalid
  ghost.uGhostAmount.value = valid ? 0.45 : 0.6
}

export function ghostUniforms(ghost: GhostTint): Record<string, IUniform> {
  return { ...(ghost ?? { uGhost: { value: GHOST_COLORS.valid }, uGhostAmount: { value: 0 } }) }
}

export function floraDepthMaterial(kind: Kind, alphaTexture?: Texture): MeshDepthMaterial {
  const m = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: DoubleSide })
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, floraClock)
    if (alphaTexture) shader.uniforms.uLeafMask = { value: alphaTexture }
    shader.vertexShader = `#define ${kind}\n` + replaceAll(shader.vertexShader, [
      ['#include <common>', `#include <common>\n${FLORA_VERTEX_PARS}`],
      ['#include <begin_vertex>', FLORA_BEGIN_VERTEX_DEPTH],
      ['#include <project_vertex>', FLORA_PROJECT],
    ])
  }
  m.customProgramCacheKey = () => `flora-depth-${kind}`
  return m
}

export interface LeafLook {
  fresh: string
  mature: string
  vein: string
  veinStrength: number
  /** Color de la zona variegada (halo de nervios o margen). */
  variegation: string
  variegationStrength: number
  /** Envés respecto al haz. */
  back: string
  /** Tinte y fuerza de la luz transmitida. */
  transmit: [number, number, number]
  roughness: number
  clearcoat?: number
  normalScale: number
  wrap?: number
}

const LEAF_COLOR = /* glsl */ `
  float isStem = step(1.5, vFlora.x);
  vec2 leafUv = vec2(min(vFlora.x, 1.0), vFlora.y);
  vec4 leafMask = texture2D(uLeafMask, leafUv);
  float vein = leafMask.r * (1.0 - isStem);
  float mottle = leafMask.g;
  float edge = abs(leafUv.x - 0.5) * 2.0;
  vec3 leaf = mix(uMature, uFresh, vTone.z);
  leaf *= 0.82 + 0.36 * mottle;
  leaf *= mix(vec3(0.86, 0.9, 0.84), vec3(1.14, 1.08, 1.1), vPhase);
  leaf = mix(leaf, uVariegation, leafMask.b * uVariegationStrength * (0.55 + 0.45 * fract(vPhase * 7.3)));
  leaf = mix(leaf, uVein, vein * uVeinStrength);
  leaf = mix(leaf, uStem, isStem);
  // Clorosis: amarillea antes el limbo que los nervios.
  float chlorosis = clamp(vTone.x * 1.35 - vein * 0.25 * (1.0 - vTone.x) + (mottle - 0.5) * 0.35 * step(0.01, vTone.x), 0.0, 1.0);
  vec3 sallow = mix(vec3(0.29, 0.27, 0.075), vec3(0.38, 0.31, 0.115), mottle);
  sallow = mix(sallow, mix(uVein, vec3(0.5, 0.44, 0.2), 0.45), vein * uVeinStrength * 0.8);
  leaf = mix(leaf, sallow, chlorosis * 0.92);
  // Necrosis: avanza desde el margen y el ápice hacia el nervio.
  float reach = clamp(max(edge, leafUv.y * 0.9) * 0.62 + mottle * 0.38, 0.0, 1.0);
  float necrosis = smoothstep(0.0, 0.3, vTone.y * 1.32 - (1.0 - reach));
  vec3 withered = mix(vec3(0.115, 0.062, 0.03), vec3(0.24, 0.15, 0.075), clamp(mottle * 0.7 + fract(vPhase * 5.1) * 0.5, 0.0, 1.0));
  leaf = mix(leaf, withered * (0.75 + 0.4 * vein), necrosis);
  if (!gl_FrontFacing) leaf = mix(leaf, mix(uBack, leaf * 1.2, 0.35), 0.8 * (1.0 - necrosis) * (1.0 - isStem));
  leaf *= mix(0.2, 1.0, vTone.w);
  diffuseColor.rgb = leaf;
  floraThin = (1.0 - vein * 0.5) * (1.0 - necrosis * 0.75) * mix(0.45, 1.0, vTone.w) * (1.0 - isStem * 0.8);
`

export function leafMaterial(look: LeafLook, maps: LeafMaps, name: string, ghost: GhostTint = null): MeshPhysicalMaterial {
  const m = new MeshPhysicalMaterial({
    color: '#ffffff', roughness: look.roughness, metalness: 0, side: DoubleSide, normalMap: maps.normal,
    normalScale: new Vector2(look.normalScale, look.normalScale), clearcoat: look.clearcoat ?? 0, clearcoatRoughness: 0.4,
    specularIntensity: 0.8,
  })
  const uniforms: Record<string, IUniform> = {
    ...floraClock, ...ghostUniforms(ghost),
    uLeafMask: { value: maps.mask },
    uFresh: { value: new Color(look.fresh) }, uMature: { value: new Color(look.mature) },
    uVein: { value: new Color(look.vein) }, uVeinStrength: { value: look.veinStrength },
    uVariegation: { value: new Color(look.variegation) }, uVariegationStrength: { value: look.variegationStrength },
    uBack: { value: new Color(look.back) }, uStem: { value: new Color('#5b4a2c') },
    uTransmit: { value: new Color(...look.transmit) }, uWrap: { value: look.wrap ?? 0.25 },
  }
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    patchVertex(shader, 'FLORA_LEAF')
    shader.fragmentShader = replaceAll(shader.fragmentShader, [
      ['#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${TRANSLUCENT_LIGHTING}`],
      ['#include <common>', `#include <common>\n${FLORA_FRAGMENT_PARS}
uniform sampler2D uLeafMask; uniform vec3 uFresh; uniform vec3 uMature; uniform vec3 uVein; uniform float uVeinStrength;
uniform vec3 uVariegation; uniform float uVariegationStrength; uniform vec3 uBack; uniform vec3 uStem;`],
      ['#include <color_fragment>', LEAF_COLOR],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = mix(clamp(roughness + (mottle - 0.5) * 0.22 + vein * 0.08, 0.05, 1.0), 0.92, max(necrosis, isStem * 0.6));'],
      ['#include <lights_physical_fragment>', `#include <lights_physical_fragment>
#ifdef USE_CLEARCOAT
  material.clearcoat *= (1.0 - necrosis) * (gl_FrontFacing ? 1.0 : 0.3);
#endif`],
      ['#include <tonemapping_fragment>', GHOST_FRAGMENT],
    ])
  }
  m.customProgramCacheKey = () => 'flora-leaf'
  m.name = name
  applyGhost(m, ghost)
  return m
}

const STEM_COLOR = /* glsl */ `
  vec4 grain = noise3(vec3(vFlora.x * 0.5, vFlora.y * 0.22 + vPhase * 3.0, vPhase));
  vec3 stem = mix(uGreen, uWoody, vTone.z) * (0.86 + 0.3 * grain.w);
  stem = mix(stem, vec3(0.4, 0.33, 0.1), vTone.x * 0.8);
  stem = mix(stem, vec3(0.13, 0.078, 0.042) * (1.0 + 0.4 * grain.w), clamp(vTone.y * 1.1, 0.0, 1.0));
  stem *= mix(0.2, 1.0, vTone.w);
  diffuseColor.rgb = stem;
  floraThin = 0.35;
`

export function stemMaterial(noise: Data3DTexture, ghost: GhostTint = null): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ roughness: 0.62, metalness: 0, side: FrontSide })
  const uniforms: Record<string, IUniform> = {
    ...floraClock, ...ghostUniforms(ghost), uNoise: { value: noise },
    uGreen: { value: new Color('#6d8248') }, uWoody: { value: new Color('#5d4630') },
    uTransmit: { value: new Color(0.7, 0.8, 0.3) }, uWrap: { value: 0.2 },
  }
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    patchVertex(shader, 'FLORA_STEM')
    shader.fragmentShader = replaceAll(shader.fragmentShader, [
      ['#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${TRANSLUCENT_LIGHTING}`],
      ['#include <common>', `#include <common>\n${FLORA_FRAGMENT_PARS}\n${NOISE3_PARS}\nuniform vec3 uGreen; uniform vec3 uWoody;`],
      ['#include <color_fragment>', STEM_COLOR],
      ['#include <tonemapping_fragment>', GHOST_FRAGMENT],
    ])
  }
  m.customProgramCacheKey = () => 'flora-stem'
  applyGhost(m, ghost)
  return m
}

const MOSS_COLOR = /* glsl */ `
  vec4 frond = texture2D(uLeafMask, vFlora.xy);
  // Los niveles de mipmap diluyen el recorte: se compensa para que el musgo no se deshaga a distancia.
  vec2 texel = fwidth(vFlora.xy) * 512.0;
  float lod = max(0.0, 0.5 * log2(max(dot(texel, texel) * 0.5, 1.0)));
  float light = frond.r / max(frond.a, 0.15);
  float tip = frond.g / max(frond.a, 0.15);
  diffuseColor.a *= min(1.0, frond.a * (1.0 + lod * 0.42));
  vec4 patchy = noise3(vFloraWorld * vec3(0.55, 0.3, 0.55));
  vec4 fine = noise3(vFloraWorld * 2.3 + 0.4);
  float young = clamp(vTone.z + tip * 0.35 + patchy.w * 0.45, 0.0, 1.0);
  vec3 moss = mix(uDeep, uMid, clamp(light * 1.1, 0.0, 1.0));
  moss = mix(moss, uTip, young * smoothstep(0.35, 1.0, light) * 0.85);
  moss *= mix(vec3(0.84, 0.92, 0.9), vec3(1.18, 1.06, 0.92), clamp(vPhase * 0.6 + fine.w * 0.4 + 0.2, 0.0, 1.0));
  moss = mix(moss, vec3(0.36, 0.29, 0.1) * (0.4 + 0.75 * light), clamp(vTone.x + patchy.w * 0.35 * step(0.02, vTone.x), 0.0, 1.0) * 0.9);
  moss = mix(moss, mix(vec3(0.07, 0.042, 0.022), vec3(0.2, 0.13, 0.07), light), clamp(vTone.y * 1.2 + patchy.w * 0.4 * step(0.02, vTone.y), 0.0, 1.0));
  // La base del mechón queda en penumbra; las puntas reciben la luz.
  float depth = smoothstep(0.0, 0.75, vFlora.z);
  moss *= mix(0.14, 1.08, depth) * mix(0.16, 1.0, vTone.w);
  // diffuse es el color del material: HardscapeSystem lo usa para resecar el musgo de piedras y troncos.
  diffuseColor.rgb = moss * diffuse;
  floraThin = depth * 0.8;
`

export interface MossPalette { deep: string; mid: string; tip: string }
export const MOSS_PALETTE: MossPalette = { deep: '#1f2915', mid: '#535f35', tip: '#a39a58' }

export function mossMaterial(noise: Data3DTexture, texture: Texture, ghost: GhostTint = null): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ roughness: 0.88, metalness: 0, side: DoubleSide, alphaTest: 0.42 })
  const uniforms: Record<string, IUniform> = {
    ...floraClock, ...ghostUniforms(ghost), uNoise: { value: noise }, uLeafMask: { value: texture },
    uDeep: { value: new Color(MOSS_PALETTE.deep) }, uMid: { value: new Color(MOSS_PALETTE.mid) }, uTip: { value: new Color(MOSS_PALETTE.tip) },
    uTransmit: { value: new Color(0.6, 0.62, 0.34) }, uWrap: { value: 0.45 },
  }
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    patchVertex(shader, 'FLORA_LEAF')
    shader.fragmentShader = replaceAll(shader.fragmentShader, [
      ['#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${TRANSLUCENT_LIGHTING}`],
      ['#include <common>', `#include <common>\n${FLORA_FRAGMENT_PARS}\n${NOISE3_PARS}\nuniform sampler2D uLeafMask; uniform vec3 uDeep; uniform vec3 uMid; uniform vec3 uTip;`],
      ['#include <color_fragment>', MOSS_COLOR],
      // Normal suave común al mechón: las láminas no deben delatar su plano.
      ['#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);\nnonPerturbedNormal = normal;'],
      ['#include <tonemapping_fragment>', GHOST_FRAGMENT],
    ])
  }
  m.customProgramCacheKey = () => 'flora-moss'
  applyGhost(m, ghost)
  return m
}

const FUNGUS_COLOR = /* glsl */ `
  float part = floor(vFlora.x * 0.5 + 0.001);
  float turn = fract(vFlora.x);
  float r = vFlora.y;
  vec4 grain = noise3(vec3(vFloraWorld * 1.7));
  vec3 cream = vec3(0.46, 0.33, 0.2);
  vec3 tan_ = vec3(0.24, 0.115, 0.05);
  vec3 pale = vec3(0.5, 0.44, 0.35);
  vec3 tint = vTone.z < 0.5 ? mix(cream, tan_, vTone.z * 2.0) : mix(tan_, pale, vTone.z * 2.0 - 1.0);
  vec3 cap = tint * mix(0.42, 1.15, smoothstep(0.0, 0.9, r));
  float striae = 0.5 + 0.5 * cos(turn * 6.2831 * 34.0);
  cap *= 1.0 - 0.3 * striae * smoothstep(0.45, 1.0, r);
  cap *= 0.92 + 0.16 * grain.w;
  float gill = 0.5 + 0.5 * cos(turn * 6.2831 * 40.0);
  vec3 under = mix(tint, vec3(0.62, 0.52, 0.4), 0.6) * mix(0.28, 0.95, gill) * mix(0.55, 1.0, r);
  vec3 foot = mix(tint * 0.55, vec3(0.62, 0.55, 0.44), smoothstep(0.0, 0.85, r)) * (0.9 + 0.2 * grain.w);
  vec3 fungus = part < 0.5 ? cap : (part < 1.5 ? under : foot);
  fungus = mix(fungus, vec3(0.1, 0.06, 0.035), vTone.y * mix(0.7, 1.0, r));
  diffuseColor.rgb = fungus * mix(0.25, 1.0, vTone.w);
  floraThin = part < 1.5 ? 0.35 + 0.65 * smoothstep(0.3, 1.0, r) : 0.5;
`

export function fungusMaterial(noise: Data3DTexture): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ roughness: 0.5, metalness: 0, side: FrontSide })
  const uniforms: Record<string, IUniform> = {
    ...floraClock, ...ghostUniforms(null), uNoise: { value: noise }, uTransmit: { value: new Color(1, 0.72, 0.45) }, uWrap: { value: 0.45 },
  }
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    patchVertex(shader, 'FLORA_FUNGUS')
    shader.fragmentShader = replaceAll(shader.fragmentShader, [
      ['#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${TRANSLUCENT_LIGHTING}`],
      ['#include <common>', `#include <common>\n${FLORA_FRAGMENT_PARS}\n${NOISE3_PARS}`],
      ['#include <color_fragment>', FUNGUS_COLOR],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = part < 0.5 ? mix(0.34, 0.55, r) : 0.75;'],
    ])
  }
  m.customProgramCacheKey = () => 'flora-fungus'
  return m
}

/** Cojín bajo los mechones: penumbra vegetal que tapa la tierra. */
export function mossMatMaterial(noise: Data3DTexture, ghost: GhostTint = null): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ roughness: 0.96, metalness: 0 })
  const uniforms: Record<string, IUniform> = {
    ...ghostUniforms(ghost), uNoise: { value: noise }, uDeep: { value: new Color(MOSS_PALETTE.deep) }, uMid: { value: new Color(MOSS_PALETTE.mid) },
  }
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = replaceAll(shader.vertexShader, [
      ['#include <common>', '#include <common>\nattribute vec3 aMatTone;\nvarying vec3 vMatTone;\nvarying vec3 vMatPos;'],
      ['#include <begin_vertex>', '#include <begin_vertex>\nvMatTone = aMatTone;\nvMatPos = (modelMatrix * vec4(position, 1.0)).xyz;'],
    ])
    shader.fragmentShader = replaceAll(shader.fragmentShader, [
      ['#include <common>', `#include <common>\n${NOISE3_PARS}\nvarying vec3 vMatTone; varying vec3 vMatPos; uniform vec3 uDeep; uniform vec3 uMid; uniform vec3 uGhost; uniform float uGhostAmount;`],
      ['#include <color_fragment>', /* glsl */ `
        vec4 g1 = noise3(vMatPos * 3.1);
        vec4 g2 = noise3(vMatPos * 9.7);
        float lit = clamp(0.35 + g1.w * 0.3 + g2.w * 0.45, 0.0, 1.0);
        vec3 mat_ = mix(uDeep * 0.55, uMid * 0.8, lit);
        mat_ = mix(mat_, vec3(0.2, 0.15, 0.055) * (0.5 + lit), vMatTone.x * 0.9);
        mat_ = mix(mat_, vec3(0.075, 0.047, 0.027) * (0.6 + lit), vMatTone.y);
        diffuseColor.rgb = mat_ * vMatTone.z;`],
      ['#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 bumpWorld = g1.xyz * 0.5 + g2.xyz * 0.6;
        normal = normalize(normal - (viewMatrix * vec4(bumpWorld, 0.0)).xyz * 0.7);`],
      ['#include <tonemapping_fragment>', GHOST_FRAGMENT],
    ])
  }
  m.customProgramCacheKey = () => 'flora-moss-mat'
  applyGhost(m, ghost)
  return m
}
