import { DoubleSide, FrontSide, MeshStandardMaterial, type Data3DTexture, type IUniform, type WebGLProgramParametersWithUniforms } from 'three'
import { NOISE3_PARS } from '../core/glsl'
import { applyGhost, ghostUniforms, type GhostTint } from '../core/materials'

const inject = (shader: WebGLProgramParametersWithUniforms, attribute: string, color: string) => {
  const put = (source: string, chunk: string, code: string) => {
    if (!source.includes(chunk)) throw new Error(`Falta el bloque de shader ${chunk}`)
    return source.replace(chunk, code)
  }
  let v = shader.vertexShader
  v = put(v, '#include <common>', `#include <common>\nattribute vec3 ${attribute};\nvarying vec3 vData;\nvarying vec3 vLocal;\nvarying vec3 vUpWorld;\nvarying vec2 vGrain;`)
  v = put(v, '#include <begin_vertex>', `#include <begin_vertex>\nvData = ${attribute};\nvLocal = position;\nvUpWorld = mat3(modelMatrix) * normal;\n#ifdef HARD_WOOD\nvGrain = uv;\n#else\nvGrain = vec2(0.0);\n#endif`)
  shader.vertexShader = v
  let f = shader.fragmentShader
  f = put(f, '#include <common>', `#include <common>\n${NOISE3_PARS}\nvarying vec3 vData; varying vec3 vLocal; varying vec3 vUpWorld; varying vec2 vGrain; uniform vec3 uGhost; uniform float uGhostAmount; uniform float uMossy; uniform float uVigor; uniform mat3 normalMatrix;`)
  f = put(f, '#include <color_fragment>', color)
  f = put(f, '#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
  // El relieve fino viene del gradiente del ruido 3D: sin uv, sin costuras y estable al alejarse.
  f = put(f, '#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal - normalMatrix * bump);')
  f = put(f, '#include <tonemapping_fragment>', 'gl_FragColor.rgb = mix(gl_FragColor.rgb, uGhost, uGhostAmount);\n#include <tonemapping_fragment>')
  shader.fragmentShader = f
}

/** Verdín y tierra compartidos por piedra y madera. El verdín reseco se retira desde los bordes y queda en costra pajiza. */
const GROWTH = /* glsl */ `
  float parched = 1.0 - uVigor;
  float upward = normalize(vUpWorld).y;
  vec4 patchN = noise3(vLocal * 0.9 + 0.17);
  vec4 fuzz = noise3(vLocal * 11.0) * 0.55 + noise3(vLocal * 33.0 + 0.4) * 0.6;
`

const ROCK_COLOR = /* glsl */ `
  ${GROWTH}
  vec4 broad = fbm3(vLocal * 0.8 + vData.y * 3.7);
  vec4 grain = noise3(vLocal * 5.3);
  vec4 speck = noise3(vLocal * 19.0 + 0.5);
  vec4 grit = noise3(vLocal * 47.0 + 0.2);
  float tint = fract(vData.y * 7.13);
  vec3 cool = vec3(0.158, 0.155, 0.145);
  vec3 warm = vec3(0.215, 0.178, 0.134);
  vec3 dark = vec3(0.115, 0.105, 0.094);
  vec3 stone = mix(cool, warm, clamp(tint + broad.w * 0.7, 0.0, 1.0));
  // Bancos: cada capa conserva su mineral.
  float band = vData.z > 1.5 ? 0.5 : vData.z;
  stone *= mix(0.72, 1.3, band);
  stone = mix(stone, dark, smoothstep(0.15, 0.6, broad.w - grain.w * 0.25) * 0.55);
  stone = mix(stone, vec3(0.27, 0.15, 0.075), smoothstep(0.2, 0.62, patchN.w + grain.w * 0.3) * 0.32);
  stone *= 0.86 + 0.3 * grain.w + 0.24 * speck.w + 0.26 * grit.w;
  stone *= 1.0 + 0.55 * max(0.0, grit.w * speck.w) * step(patchN.w, 0.5);
  // Liquen pálido en manchas de borde irregular.
  float lichen = smoothstep(0.3, 0.42, noise3(vLocal * 2.3 + 0.7).w + fuzz.w * 0.22) * step(vData.z, 1.5);
  stone = mix(stone, vec3(0.36, 0.38, 0.29) * (0.8 + 0.5 * fuzz.w), lichen * 0.5);
  stone *= mix(0.32, 1.08, vData.x);
  // Verdín en lo alto y en las grietas; humedad y tierra junto al suelo.
  float height = vData.z > 1.5 ? 0.2 : vLocal.y;
  float algae = smoothstep(0.1 + 0.22 * parched, 0.75 + 0.22 * parched, upward * 0.55 + patchN.w * 0.75 + (0.62 - vData.x) * 0.9 + fuzz.w * 0.18) * step(vData.z, 1.5) * uMossy;
  stone = mix(stone, mix(vec3(0.105, 0.125, 0.042), vec3(0.2, 0.18, 0.125), parched) * (0.85 + 0.6 * fuzz.w), algae * 0.72);
  float soil = smoothstep(0.03, -0.09, height + patchN.w * 0.07 + fuzz.w * 0.02);
  stone = mix(stone, vec3(0.052, 0.036, 0.024) * (1.0 + 0.5 * fuzz.w), soil * 0.85);
  diffuseColor.rgb = max(stone, vec3(0.012));
  float rough = clamp(0.8 + 0.14 * grain.w - soil * 0.22 + algae * 0.1, 0.35, 1.0);
  vec3 bump = grain.xyz * 0.3 + speck.xyz * 0.2 + grit.xyz * 0.16 + broad.xyz * 0.22 + fuzz.xyz * algae * 0.25;
`

const WOOD_COLOR = /* glsl */ `
  ${GROWTH}
  float exposed = vData.y;
  float drift = vData.z;
  // Fibra: ruido muy estirado a lo largo de la pieza.
  vec4 fibre = noise3(vec3(vGrain.x * 9.0, vGrain.y * 0.8, drift * 3.0));
  vec4 fine = noise3(vec3(vGrain.x * 26.0, vGrain.y * 2.1, 0.3));
  vec4 chip = noise3(vLocal * 6.0);
  // Fibras de la corteza a lo largo del tronco (eje x del modelo).
  vec4 strand = noise3(vLocal * vec3(2.2, 17.0, 17.0) + chip.w * 0.06);
  vec3 bark = mix(vec3(0.03, 0.02, 0.014), vec3(0.165, 0.118, 0.08), clamp(vData.x * 0.9 + chip.w * 0.3 + fuzz.w * 0.12, 0.0, 1.0));
  bark *= 1.0 + 0.55 * strand.w;
  bark = mix(bark, vec3(0.2, 0.172, 0.14), smoothstep(0.1, 0.6, patchN.w + chip.w * 0.4) * 0.35 * vData.x);
  vec3 silver = mix(vec3(0.1, 0.07, 0.046), vec3(0.36, 0.275, 0.19), clamp(0.5 + fibre.w * 0.55 + fine.w * 0.3 + patchN.w * 0.3, 0.0, 1.0)) * mix(0.35, 1.1, vData.x);
  vec3 root = mix(vec3(0.05, 0.031, 0.02), vec3(0.19, 0.125, 0.078), clamp(0.45 + fibre.w * 0.5 + fine.w * 0.35, 0.0, 1.0)) * mix(0.35, 1.12, vData.x);
  vec3 timber = drift > 0.7 ? silver : (drift > 0.3 ? root : bark);
  vec3 heart = mix(vec3(0.085, 0.05, 0.028), vec3(0.34, 0.22, 0.125), clamp(0.42 + fibre.w * 0.55 + fine.w * 0.4, 0.0, 1.0)) * mix(0.12, 1.1, vData.x);
  timber = mix(timber, heart, exposed);
  float algae = smoothstep(0.18 + 0.22 * parched, 0.8 + 0.22 * parched, upward * 0.7 + patchN.w * 0.8 + fuzz.w * 0.16 - drift * 0.55) * (1.0 - exposed * 0.7) * uMossy;
  timber = mix(timber, mix(vec3(0.1, 0.12, 0.038), vec3(0.175, 0.155, 0.105), parched) * (0.8 + 0.7 * fuzz.w), algae * 0.75);
  float soil = smoothstep(0.05, -0.1, vLocal.y + 0.05 * patchN.w + 0.06 * step(drift, 0.3) * 1.0);
  timber = mix(timber, vec3(0.045, 0.031, 0.021), soil * 0.7);
  diffuseColor.rgb = max(timber, vec3(0.008));
  float rough = clamp(0.84 + 0.1 * fine.w - 0.12 * drift, 0.4, 1.0);
  vec3 bump = (chip.xyz * 0.3 + strand.xyz * vec3(0.05, 0.5, 0.5)) * (1.0 - drift) + fuzz.xyz * 0.2 + noise3(vLocal * 31.0).xyz * 0.16;
`

/** `mossy` va de 0 (limpio) a 1 (con verdín) y `vigor`, de 0 (verdín reseco) a 1 (lozano). Se comparten entre los materiales de la escena. */
export function hardMaterial(kind: 'rock' | 'wood', noise: Data3DTexture, mossy: IUniform<number>, vigor: IUniform<number>, ghost: GhostTint = null): MeshStandardMaterial {
  const wood = kind === 'wood'
  const m = new MeshStandardMaterial({ roughness: 0.9, metalness: 0, side: wood ? DoubleSide : FrontSide })
  const uniforms: Record<string, IUniform> = { ...ghostUniforms(ghost), uNoise: { value: noise }, uMossy: mossy, uVigor: vigor }
  if (wood) m.defines = { ...m.defines, HARD_WOOD: '' }
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    inject(shader, wood ? 'aWood' : 'aRock', wood ? WOOD_COLOR : ROCK_COLOR)
  }
  m.customProgramCacheKey = () => `flora-hard-${kind}`
  applyGhost(m, ghost)
  return m
}
