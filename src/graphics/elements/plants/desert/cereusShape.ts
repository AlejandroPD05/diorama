import { Vector3, type BufferGeometry, type MeshPhysicalMaterial } from 'three'
import { lerp, smoothstep } from '@/core/math'
import { createRng } from '@/core/rng'
import { MeshBuilder } from '../../core/leafGeometry'
import type { GhostTint } from '../../core/materials'
import { bakeLeaf, voronoi, type LeafMaps } from '../../core/textures'
import { loft, spine, type Surface } from './loft'
import { succulentMaterial } from './material'

const RIBS = 7
/** Radio de la columna medido en longitudes de tramo: la pieza se escala por igual para que doblarla no la deforme. */
export const SEGMENT_RADIUS = 1.36
/** Altura del casquete sobre el tramo, en longitudes de tramo. */
export const SEGMENT_DOME = 1.45
/** `young` lleva la distancia al ápice en tramos entre este tope; solo el tramo 0 enseña el casquete. */
export const TIP_RANGE = 32

const STEP = (Math.PI * 2) / RIBS
/** Posición dentro de la costilla: valle, flanco y cresta redondeada. */
const PHASES = [0, 0.27, 0.42, 0.58, 0.73]

function ribRadius(phase: number, depth: number): number {
  const d = Math.abs(phase - 0.5) * 2
  return 1 - depth * smoothstep(0.02, 1, d) * lerp(0.8, 1, d)
}

/** Perfil del tramo con su casquete: la cresta se abomba en la aréola y el ápice se cierra en cúpula hundida. */
const body: Surface = (s, a, out) => {
  const phase = ((a / STEP) % 1 + 1) % 1
  const dome = Math.max(0, s - 1) / SEGMENT_DOME
  const crest = 1 - Math.abs(phase - 0.5) * 2
  const swell = 1 + 0.02 * (1 - Math.cos(Math.PI * 2 * Math.min(1, Math.max(0, s)))) * crest
  const r = SEGMENT_RADIUS * ribRadius(phase, 0.4) * swell * Math.pow(Math.max(0, 1 - dome * dome), 0.5)
  // Las costillas rebasan el centro: el ápice de una columna es un hoyuelo.
  const z = dome > 0 ? 1 + SEGMENT_DOME * (dome - 0.16 * Math.pow(dome, 6)) : s
  return out.set(Math.sin(a) * r, Math.cos(a) * r, z)
}

/** Tramo de columna: 7 costillas, una aréola por costilla y casquete apical. uv.x: 0–7 costilla, 10 espina, 20 lana (+2 si es del casquete). */
export function cereusSegment(): BufferGeometry {
  const b = new MeshBuilder()
  const rng = createRng(5113)
  const cols = [...Array.from({ length: RIBS }, (_, r) => PHASES.map((q) => (r + q) * STEP)).flat(), RIBS * STEP]
  const uv = (s: number, a: number): [number, number] => [a / STEP, s]
  loft(b, [-0.08, 0.5, 1], cols, body, uv)
  loft(b, [1, 1 + SEGMENT_DOME * 0.45, 1 + SEGMENT_DOME * 0.8, 1 + SEGMENT_DOME], cols, body, uv)
  const at = new Vector3(), out = new Vector3(), side = new Vector3(), from = new Vector3(), to = new Vector3(), normal = new Vector3()
  const cluster = (a: number, s: number, count: number, reach: number, lift: number, u: number, wool: boolean) => {
    body(s, a, at)
    out.set(Math.sin(a), Math.cos(a), lift).normalize()
    side.set(Math.cos(a), -Math.sin(a), 0)
    normal.copy(out)
    if (wool) {
      // Cojín de lana abombado sobre la cresta.
      const w = 0.13
      const mid = b.vertex(at.x + out.x * 0.07, at.y + out.y * 0.07, at.z + 0.01, u + 10, 1)
      b.normals.push(out.x, out.y, out.z)
      for (let i = 0; i < 6; i++) {
        const x = -Math.cos((i / 6) * Math.PI * 2), z = Math.sin((i / 6) * Math.PI * 2)
        b.vertex(at.x + side.x * x * w - out.x * 0.03, at.y + side.y * x * w - out.y * 0.03, at.z + z * w * 1.2, u + 10, 0)
        b.normals.push(out.x * 0.8 + side.x * x * 0.5, out.y * 0.8 + side.y * x * 0.5, z * 0.5)
      }
      for (let i = 0; i < 6; i++) b.indices.push(mid, mid + 1 + i, mid + 1 + ((i + 1) % 6))
    }
    for (let i = 0; i < count; i++) {
      const central = i === count - 1
      const t = ((i + rng.range(-0.2, 0.2)) / (count - 1)) * Math.PI * 2 + 0.3
      const flat = central ? 0.25 : rng.range(0.8, 1)
      const length = reach * (central ? 1.45 : rng.range(0.75, 1.1))
      from.copy(at).addScaledVector(out, 0.03)
      to.copy(from).addScaledVector(out, length * (central ? 0.95 : 0.55)).addScaledVector(side, Math.cos(t) * length * flat)
      to.z += Math.sin(t) * length * flat
      const across = new Vector3().subVectors(to, from).cross(out)
      if (across.lengthSq() < 1e-4) across.copy(side)
      spine(b, from, to, 0.03, across, normal, u + (central ? 0.5 : 0))
    }
  }
  for (let r = 0; r < RIBS; r++) {
    cluster((r + 0.5) * STEP, 0.5, 8, 0.52, 0.12, 10.2, true)
    cluster((r + 0.5) * STEP, 1 + SEGMENT_DOME * 0.5, 6, 0.5, 1.1, 12.2, false)
  }
  return b.build()
}

/** r = grieta de corcho, g = moteado, b = manchas de pruina. */
export function cereusMaps(): LeafMaps {
  const maps = bakeLeaf(256, (u, v) => {
    const c = voronoi(u * 7, v * 7, 503)
    const f = voronoi(u * 19, v * 19, 509)
    const bark = voronoi(u * 5, v * 16, 521)
    const crack = 1 - smoothstep(0.03, 0.22, bark.edge)
    return { vein: crack, tone: c.tone * 0.5 + f.tone * 0.5, variegation: smoothstep(0.05, 0.5, c.edge), height: 0.6 - crack * 0.5 + f.tone * 0.12 }
  }, 2.6)
  return maps
}

const COLOR = /* glsl */ `
  float part = floor(vFlora.x * 0.1 + 0.001);
  float apex = 1.0 - step(0.01, vTone.z);
  // Se interpola dentro del tramo: con un tono por pieza se verían anillos.
  float grown = 1.0 - smoothstep(-1.5, 6.5, vTone.z * 32.0 + 1.0 - vFlora.y);
  if (vFlora.y > 1.001 && part < 0.5 && apex < 0.5) discard;
  if (part > 0.5 && mod(vFlora.x, 10.0) > 1.5 && apex < 0.5) discard;
  float phase = fract(vFlora.x);
  float crest = 1.0 - abs(phase - 0.5) * 2.0;
  // El patrón se lee en el mundo a lo alto para que no se repita tramo a tramo.
  vec2 at = vec2(vFlora.x * 0.23 + floor(vFlora.x) * 0.31, vFloraWorld.y * 3.1);
  at = abs(fract(at * 0.5) * 2.0 - 1.0);
  mapUv = at;
  vec4 mask = texture2D(uLeafMask, at);
  float dry = clamp(vTone.y * 1.1, 0.0, 1.0);
  // vPhase trae la cota de mundo hasta la que sube el corcho.
  float cork = clamp((vPhase - vFloraWorld.y) * 3.6, 0.0, 1.0);
  if (part < 0.5) {
    float dome = smoothstep(1.0, 2.0, vFlora.y);
    vec3 skin = mix(uDeep, uSkin, smoothstep(0.0, 0.85, crest));
    skin = mix(skin, uYoung, clamp(grown * 0.75 + dome * 0.35, 0.0, 1.0));
    skin *= 0.93 + 0.14 * mask.g;
    skin = mix(skin, uBloom, (0.14 + 0.06 * mask.b + 0.36 * graze) * (1.0 - 0.5 * grown));
    skin = mix(skin, uYoung * 1.12, smoothstep(0.86, 1.0, crest) * 0.3);
    vec3 pale = mix(vec3(0.24, 0.215, 0.1), vec3(0.4, 0.34, 0.18), clamp(mask.g * 0.6 + crest * 0.4, 0.0, 1.0));
    skin = mix(skin, pale, vTone.x * 0.72);
    vec3 bark = mix(vec3(0.13, 0.09, 0.055), vec3(0.32, 0.25, 0.165), clamp(mask.g * 0.55 + crest * 0.45, 0.0, 1.0)) * (1.0 - 0.55 * mask.r);
    float corky = smoothstep(0.08, 0.72, cork + (mask.g - 0.5) * 0.9 * step(0.01, cork) - (1.0 - crest) * 0.25 * (1.0 - cork));
    skin = mix(skin, bark, corky);
    vec3 dead = mix(vec3(0.12, 0.07, 0.036), vec3(0.33, 0.22, 0.12), clamp(mask.g * 0.5 + crest * 0.5, 0.0, 1.0));
    float rot = smoothstep(0.1, 0.7, dry + (mask.g - 0.5) * 0.4 * step(0.01, dry));
    skin = mix(skin, dead, rot);
    // Entre costillas entra poca luz.
    flesh = skin * mix(0.4, 1.0, smoothstep(0.0, 0.62, crest + dome * 0.35));
    float rugged = max(corky, rot);
    rough = mix(0.5 + 0.14 * mask.b, 0.92, rugged);
    relief = max(max(corky * 0.7, rot * 0.42), vTone.x * 0.1);
    floraThin = 0.2;
  } else if (part < 1.5) {
    float central = step(0.4, phase);
    vec3 needle = mix(uSpine, uHook, central * 0.35 + (1.0 - vFlora.y) * 0.45);
    needle = mix(needle, uGold, grown * 0.6);
    flesh = mix(needle, needle * vec3(0.6, 0.55, 0.5), max(cork * 0.8, dry * 0.7));
    rough = 0.45;
    bristle = 1.0;
  } else {
    flesh = uWool * mix(0.65, 1.0, vFlora.y) * mix(vec3(1.0), vec3(0.5, 0.42, 0.34), max(cork * 0.8, dry * 0.8));
    rough = 0.95;
    bristle = 1.0;
  }
`

export const cereusMaterial = (maps: LeafMaps, ghost: GhostTint): MeshPhysicalMaterial => succulentMaterial({
  name: 'cereus',
  palette: { uDeep: '#42574c', uSkin: '#6b8070', uYoung: '#96aa7c', uBloom: '#b1bcb2', uSpine: '#d9cdb2', uHook: '#5b3d26', uGold: '#dcb968', uWool: '#d3c6a8' },
  color: COLOR, normalScale: 0.8, transmit: [0.4, 0.5, 0.25], wrap: 0.25,
}, maps, ghost)
