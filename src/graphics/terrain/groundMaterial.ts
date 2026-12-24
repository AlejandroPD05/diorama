import { type IUniform, MeshStandardMaterial, type MeshStandardMaterialParameters, Vector4 } from 'three'
import { substrateThickness } from '@/domain/terrain'
import type { SubstrateLayer } from '@/domain/types'
import { NOISE_GLSL } from '../shared/noise'
import { studio } from '../shared/studio'
import type { ContactField } from './contactField'
import type { EcoField } from './ecoField'
import { GROUND_LAYERS } from './bakeGround'
import type { GroundTextures } from './groundTextures'

export const MAX_PONDS = 4
const MAX_STRATA = 12

/** Uniformes comunes a todo lo que es suelo: cara superior, pared, terrones y hojarasca. */
export type GroundUniforms = Record<
  'uGroundAlbedo' | 'uGroundSurface' | 'uEco' | 'uContact' | 'uSunDir' | 'uFloor' | 'uHalfExtent' | 'uPonds' | 'uPondLevel' | 'uStrata' | 'uStrataCount' | 'uTotal' | 'uTopLayer' | 'uDrain',
  IUniform
>

export function createGroundUniforms(textures: GroundTextures, field: EcoField, contact: ContactField): GroundUniforms {
  return {
    uGroundAlbedo: { value: textures.albedo },
    uGroundSurface: { value: textures.surface },
    uEco: { value: field.texture },
    uContact: { value: contact.texture },
    uSunDir: studio.uSunDir,
    uFloor: studio.uFloor,
    uHalfExtent: { value: 1 },
    /** xy = centro, z = radio, w = llenado. */
    uPonds: { value: Array.from({ length: MAX_PONDS }, () => new Vector4()) },
    uPondLevel: { value: new Vector4(-9, -9, -9, -9) },
    uStrata: { value: Array.from({ length: MAX_STRATA }, () => new Vector4()) },
    uStrataCount: { value: 1 },
    uTotal: { value: 0 },
    uTopLayer: { value: GROUND_LAYERS.soil },
    uDrain: { value: 0 },
  }
}

/** Lleva a los uniformes el recipiente y las capas. Los materiales no se rehacen: recompilarlos detendría la imagen. */
export function applyGround(uniforms: GroundUniforms, halfExtent: number, substrate: readonly SubstrateLayer[]): void {
  // Sin capas queda un lecho fino de tierra.
  const layers = substrate.filter((l) => l.thickness > 1e-4).slice(0, MAX_STRATA)
  const strata = uniforms.uStrata.value as Vector4[]
  strata[0]!.set(1, GROUND_LAYERS.soil, 0, 0)
  let y = 0
  layers.forEach((l, i) => {
    y += l.thickness
    strata[i]!.set(y, GROUND_LAYERS[l.material], 0, 0)
  })
  const top = layers.at(-1)
  uniforms.uHalfExtent.value = halfExtent
  uniforms.uStrataCount.value = Math.max(1, layers.length)
  uniforms.uTotal.value = layers.length ? substrateThickness(layers) : 0
  uniforms.uTopLayer.value = top ? GROUND_LAYERS[top.material] : GROUND_LAYERS.soil
}

const GROUND_GLSL = /* glsl */ `
uniform sampler2DArray uGroundAlbedo;
uniform sampler2DArray uGroundSurface;
uniform sampler2D uEco;
uniform sampler2D uContact;
uniform vec3 uSunDir;
uniform vec3 uFloor;
uniform float uHalfExtent;
uniform vec4 uPonds[${MAX_PONDS}];
uniform vec4 uPondLevel;
varying vec3 vGround;
${NOISE_GLSL}

struct Ground { vec3 albedo; vec3 bump; float rough; float height; };

Ground gSample;
float gWet;
/** Altura sobre la lámina de la charca más cercana; negativa bajo el agua. */
float gSunk;

/** Dos lecturas distintas (giradas o en espejo) mezcladas por altura: ocultan la repetición del azulejo. */
Ground blendGround(float layer, vec2 uv, vec2 uvB, mat2 back, float mask) {
  vec4 a = texture(uGroundAlbedo, vec3(uv, layer));
  vec4 b = texture(uGroundAlbedo, vec3(uvB, layer));
  vec4 sa = texture(uGroundSurface, vec3(uv, layer));
  vec4 sb = texture(uGroundSurface, vec3(uvB, layer));
  float k = smoothstep(0.38, 0.62, mask + (b.a - a.a) * 0.35);
  vec3 nb = sb.xyz * 2.0 - 1.0;
  nb.xy = back * nb.xy;
  vec2 n = mix(sa.xy * 2.0 - 1.0, nb.xy, k);
  Ground g;
  g.albedo = mix(a.rgb, b.rgb, k);
  g.height = mix(a.a, b.a, k);
  g.bump = vec3(n, mix(sa.a, sb.a, k));
  g.rough = mix(sa.b, sb.b, k);
  return g;
}

Ground sampleGround(float layer, vec2 uv) {
  return blendGround(layer, uv, mat2(0.819, 0.574, -0.574, 0.819) * uv * 0.87 + vec2(0.37, 0.71),
    mat2(0.819, -0.574, 0.574, 0.819), dnNoise2(uv * 2.3 + layer * 7.0));
}

/** Variante para la pared: el contorno mide un número entero de azulejos y así cierra sin costura. */
Ground sampleWall(float layer, vec2 uv) {
  return blendGround(layer, uv, vec2(0.37 - uv.x, uv.y * 0.93 + 0.71),
    mat2(-1.0, 0.0, 0.0, 1.0), dnNoise3(vGround * 2.3 + layer * 7.0));
}

Ground mixGround(Ground a, Ground b, float k) {
  a.albedo = mix(a.albedo, b.albedo, k);
  a.bump = mix(a.bump, b.bump, k);
  a.rough = mix(a.rough, b.rough, k);
  a.height = mix(a.height, b.height, k);
  return a;
}

vec4 ecoAt(vec2 xz) { return texture2D(uEco, xz / (2.0 * uHalfExtent) + 0.5); }
float contactAt(vec2 xz) { return texture2D(uContact, xz / (2.0 * uHalfExtent) + 0.5).r; }

/** Orilla: cuánto moja cada charca el punto p (dm). */
float shoreWetness(vec3 p) {
  float w = 0.0;
  gSunk = 1.0;
  for (int i = 0; i < ${MAX_PONDS}; i++) {
    vec4 pond = uPonds[i];
    if (pond.z <= 0.0) continue;
    float above = p.y - uPondLevel[i];
    float near = 1.0 - smoothstep(pond.z * 1.02, pond.z * 1.5, length(p.xz - pond.xy));
    float ragged = 0.05 + 0.035 * dnNoise2(p.xz * 14.0);
    if (near > 0.0) gSunk = min(gSunk, above);
    w = max(w, near * (1.0 - smoothstep(0.004, ragged, above)) * smoothstep(0.0, 0.1, pond.w));
  }
  return w;
}

/** Seco = claro, mate y grisáceo; mojado = oscuro, saturado y algo brillante. */
void applyMoisture(inout vec3 albedo, inout float rough, float wet, float height) {
  float l = dot(albedo, vec3(0.3, 0.59, 0.11));
  vec3 dry = mix(albedo, l * vec3(1.12, 1.0, 0.84), 0.35) * 2.15 + 0.012;
  vec3 damp = mix(albedo, albedo * albedo * 2.6, 0.2) * 0.68;
  albedo = mix(dry, damp, smoothstep(0.1, 0.78, wet));
  // El agua brilla antes en los huecos que en las crestas.
  float film = smoothstep(0.62, 1.15, wet + (0.45 - height) * 0.35);
  rough = mix(rough, 0.4, film * 0.72);
}
`

/** Cara superior: tierra con parches húmedos, orgánicos y mineral de la capa de arriba. */
const TOP_COLOR = /* glsl */ `
{
  vec4 eco = ecoAt(vGround.xz);
  float shore = shoreWetness(vGround);
  gWet = clamp(max(eco.r, shore * 1.1) + (dnFbm2(vGround.xz * 3.1) - 0.5) * 0.22 * smoothstep(0.02, 0.3, eco.r), 0.0, 1.2);
  Ground soil = sampleGround(3.0, vGround.xz);
  Ground humus = sampleGround(2.0, vGround.xz + 0.31);
  gSample = mixGround(soil, humus, smoothstep(0.5, 0.68, dnFbm2(vGround.xz * 2.4 + 7.0) + eco.g * 0.22) * 0.8);
  if (uTopLayer < 1.5) {
    // Con grava o arena arriba, la tierra solo asoma a rodales.
    Ground mineral = sampleGround(uTopLayer, vGround.xz);
    gSample = mixGround(mineral, gSample, smoothstep(0.62, 0.74, dnFbm2(vGround.xz * 1.9) + (mineral.height - 0.5) * -0.35) * 0.55);
  }
  diffuseColor.rgb = gSample.albedo * (0.82 + 0.36 * dnFbm2(vGround.xz * 1.3 - 3.0));
  float rough = gSample.rough;
  applyMoisture(diffuseColor.rgb, rough, gWet, gSample.height);
  // Película verde de algas y protonema donde hay humedad y materia orgánica.
  float film = dnFbm2(vGround.xz * 5.3 + 21.0) * 0.75 + dnNoise2(vGround.xz * 31.0) * 0.25;
  float green = smoothstep(0.5, 0.72, film + eco.g * 0.36 - 0.13) * smoothstep(0.3, 0.6, eco.r) * (0.25 + 0.75 * eco.g);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.072, 0.098, 0.03) * (0.55 + gSample.height * 1.5), green * 0.55);
  // Bajo la lámina, limo fino y oscuro en lugar de fibras.
  float sunk = shore * (1.0 - smoothstep(-0.03, 0.004, gSunk));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.034, 0.029, 0.019) * (0.75 + 0.6 * dnFbm2(vGround.xz * 16.0)), sunk * 0.7);
  gSample.bump.xy *= 1.0 - 0.65 * shore;
  diffuseColor.rgb *= mix(0.45, 1.0, gSample.bump.z) * vOcclusion * contactAt(vGround.xz);
  gSample.rough = rough;
}
`

/** Pared: columna de capas con contactos irregulares, tal como se aprietan contra el cristal. */
const WALL_COLOR = /* glsl */ `
{
  float u = vColumn.x;
  float y = vColumn.y;
  // Si el relieve baja de la cota nominal, las capas se comprimen en proporción.
  float yy = uTotal > 0.0 ? y * max(1.0, uTotal / max(vColumn.z, 0.02)) : 0.0;
  float edge = (dnFbm2(vGround.xz * 2.6 + 3.7) - 0.5) * 0.1 + (dnFbm2(vGround.xz * 13.0 + 9.1) - 0.5) * 0.045;
  int found = uStrataCount - 1;
  for (int i = uStrataCount - 2; i >= 0; i--) {
    float fine = (dnNoise3(vGround * 34.0 + float(i) * 5.0) - 0.5) * 0.022;
    if (yy + edge * (i == 0 ? 0.7 : 1.0) + fine < uStrata[i].x) found = i;
  }
  float layer = uStrata[found].y;
  vec2 uv = vec2(u, y + float(found) * 0.43);
  gSample = sampleWall(layer, uv);
  if (found < uStrataCount - 1 && layer < 0.5) {
    // Los finos de la capa superior se cuelan entre las piedras.
    float below = uStrata[found].x - yy;
    Ground upper = sampleWall(uStrata[found + 1].y, uv + 0.17);
    float sift = (1.0 - smoothstep(0.0, 0.13, below)) * (1.0 - smoothstep(0.3, 0.62, gSample.height));
    gSample = mixGround(gSample, upper, sift);
  }
  vec4 eco = ecoAt(vGround.xz * 0.97);
  // La humedad baja por gravedad: el fondo siempre está más oscuro que la superficie.
  float depth = clamp(1.0 - y / max(vColumn.z, 0.05), 0.0, 1.0);
  gWet = clamp(eco.r * mix(0.92, 1.12, depth) + (dnFbm3(vGround * vec3(1.7, 4.0, 1.7)) - 0.5) * 0.3 * smoothstep(0.02, 0.3, eco.r), 0.0, 1.1);
  float drained = 1.0 - smoothstep(-0.006, 0.006, y - uDrain - (dnNoise2(vGround.xz * 9.0) - 0.5) * 0.008);
  diffuseColor.rgb = gSample.albedo * (0.8 + 0.4 * dnFbm3(vGround * vec3(1.1, 3.0, 1.1) + 2.0));
  float rough = gSample.rough;
  float isStone = 1.0 - smoothstep(0.0, 1.5, layer);
  vec3 stony = diffuseColor.rgb;
  float roughStone = rough;
  applyMoisture(diffuseColor.rgb, rough, gWet, gSample.height);
  // La grava apenas retiene agua: cambia mucho menos que la tierra.
  diffuseColor.rgb = mix(diffuseColor.rgb, stony * mix(1.05, 0.8, gWet), isStone * 0.85);
  rough = mix(rough, mix(roughStone, 0.5, gWet), isStone * 0.7);
  diffuseColor.rgb *= mix(1.0, 0.5, drained);
  rough = mix(rough, 0.22, drained);
  float green = smoothstep(0.55, 0.72, dnFbm3(vGround * vec3(3.2, 7.0, 3.2) + 30.0) + eco.g * 0.12) * smoothstep(0.35, 0.65, eco.r) * smoothstep(0.35, 0.0, depth);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06, 0.082, 0.026), green * 0.6);
  // Hendidura oscura junto a cada contacto y sombra bajo la superficie.
  diffuseColor.rgb *= mix(0.4, 1.0, gSample.bump.z);
  diffuseColor.rgb *= mix(0.7, 1.0, smoothstep(0.0, 0.05, vColumn.z - y));
  gSample.rough = rough;
}
`

/** Hojarasca, ramitas y terrones: solo humedad y orilla. */
const DEBRIS_COLOR = /* glsl */ `
{
  float wet = max(ecoAt(vGround.xz).r, shoreWetness(vGround));
  gWet = wet;
  if (uLeaf > 0.5) {
    // Nervio central y laterales, y bordes más tostados.
    float side = abs(vLocal.x - 0.05 * sin((vLocal.z + 0.5) * 2.6));
    float veins = smoothstep(0.35, 0.5, abs(fract((vLocal.z - side * 0.9) * 9.0) - 0.5));
    diffuseColor.rgb *= mix(1.35, 1.0, smoothstep(0.004, 0.014, side)) * (1.0 - 0.2 * veins) * mix(1.1, 0.62, smoothstep(0.08, 0.23, side));
  }
  float rough = roughness;
  vec3 c = diffuseColor.rgb;
  applyMoisture(c, rough, wet, 0.4);
  diffuseColor.rgb = mix(diffuseColor.rgb, c, uMoistureResponse) * (0.72 + 0.56 * dnFbm3(vLocal * 2.4 + vGround * 9.0)) * contactAt(vGround.xz);
  gSample.rough = mix(roughness, rough, uMoistureResponse);
}
`

export type GroundKind = 'top' | 'wall' | 'debris'

/** Ajustes de las menudencias: respuesta a la humedad, aspereza del relieve y dibujo de hoja. */
export interface DebrisLook { response?: number; grit?: number; leaf?: boolean }

/** MeshStandardMaterial con el aspecto de suelo indicado; conserva luces y sombras de three. */
export function createGroundMaterial(kind: GroundKind, uniforms: GroundUniforms, params: MeshStandardMaterialParameters = {}, { response = 1, grit = 0, leaf = false }: DebrisLook = {}): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ roughness: 0.95, metalness: 0, ...params })
  const varyings = kind === 'top' ? 'varying float vOcclusion;' : kind === 'wall' ? 'varying vec3 vColumn;' : 'varying vec3 vLocal;'
  const attributes = kind === 'top' ? 'attribute float aOcclusion;' : kind === 'wall' ? 'attribute vec3 aColumn;' : ''
  const assign = kind === 'top' ? 'vOcclusion = aOcclusion;' : kind === 'wall' ? 'vColumn = aColumn;' : 'vLocal = position;'
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uMoistureResponse: { value: response }, uGrit: { value: grit }, uLeaf: { value: leaf ? 1 : 0 } })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vGround;\n${attributes}\n${varyings}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 groundPos = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          groundPos = instanceMatrix * groundPos;
        #endif
        vGround = (modelMatrix * groundPos).xyz;
        ${assign}`)
    let fragment = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec4 uStrata[${MAX_STRATA}];
        uniform int uStrataCount;
        uniform float uTotal;
        uniform float uTopLayer;
        uniform float uDrain;
        uniform float uMoistureResponse;
        uniform float uLeaf;
        uniform float uGrit;
        ${varyings}
        ${GROUND_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${kind === 'top' ? TOP_COLOR : kind === 'wall' ? WALL_COLOR : DEBRIS_COLOR}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gSample.rough;')
    if (kind === 'wall') {
      // La pared que mira hacia abajo, como en la esfera, recibe la luz que rebota en la mesa.
      fragment = fragment.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * uFloor * (1.0 + 3.0 * max(uSunDir.y, 0.0)) * smoothstep(0.05, 0.75, -inverseTransformDirection(normal, viewMatrix).y);`)
    }
    if (kind !== 'debris') {
      // Base tangente propia: la cara superior usa x/z; la pared, contorno y vertical.
      const tangent = kind === 'top' ? 'vec3(1.0, 0.0, 0.0)' : 'normalize(cross(vec3(0.0, 1.0, 0.0), inverseTransformDirection(normal, viewMatrix)))'
      const bitangent = kind === 'top' ? 'vec3(0.0, 0.0, 1.0)' : 'vec3(0.0, 1.0, 0.0)'
      fragment = fragment.replace('#include <normal_fragment_maps>', `
        {
          vec3 gt = (viewMatrix * vec4(${tangent}, 0.0)).xyz;
          vec3 gb = (viewMatrix * vec4(${bitangent}, 0.0)).xyz;
          float relief = mix(1.0, 0.55, smoothstep(0.6, 1.0, gWet));
          normal = normalize(normal * 0.9 + (gt * gSample.bump.x + gb * gSample.bump.y) * relief * 1.35);
        }`)
    } else {
      fragment = fragment.replace('#include <normal_fragment_maps>', `
        {
          vec3 gp = vLocal * 3.2;
          float g0 = dnFbm3(gp);
          vec3 grad = vec3(dnFbm3(gp + vec3(0.12, 0.0, 0.0)), dnFbm3(gp + vec3(0.0, 0.12, 0.0)), dnFbm3(gp + vec3(0.0, 0.0, 0.12))) - g0;
          normal = normalize(normal - (viewMatrix * vec4(grad, 0.0)).xyz * 8.0 * uGrit);
        }`)
    }
    shader.fragmentShader = fragment
  }
  material.customProgramCacheKey = () => `diorama-ground-${kind}`
  return material
}
