import type { BufferGeometry, MeshPhysicalMaterial } from 'three'
import { clamp01, lerp, smoothstep } from '@/core/math'
import { MeshBuilder } from '../../core/leafGeometry'
import type { GhostTint } from '../../core/materials'
import { bakeLeaf, voronoi, type LeafMaps } from '../../core/textures'
import { loft, range, type Surface } from './loft'
import { succulentMaterial } from './material'

const HALF_WIDTH = 0.28
const ROWS = [0, 0.2, 0.42, 0.58, 0.69, 0.77, 0.84, 0.89, 0.93, 0.965, 1]

/** Semianchura: cuña desde la base, máximo en el tercio superior, hombro redondo y mucrón. */
function halfWidth(s: number): number {
  const wedge = lerp(0.5, 1, smoothstep(-0.05, 0.7, s))
  const dome = s < 0.66 ? 1 : Math.sqrt(Math.max(0, 1 - Math.pow((s - 0.66) / 0.285, 2.1)))
  const mucro = 0.1 * Math.pow(clamp01((1 - s) / 0.09), 1.2)
  return HALF_WIDTH * Math.max(wedge * dome, mucro, 0.002)
}

const surface: Surface = (s, a, out) => {
  const w = halfWidth(s)
  const x = Math.sin(a), c = Math.cos(a)
  const bulk = Math.sin((Math.PI / 2) * Math.min(1, w / HALF_WIDTH))
  // Haz cóncavo y envés en quilla: el grosor está casi todo debajo.
  const thickness = c > 0 ? 0.03 * c : 0.125 * c * (0.75 + 0.25 * Math.abs(c)) * lerp(1.15, 0.8, s)
  const spoon = 0.2 * w * x * x + 0.07 * smoothstep(0.5, 1, s)
  return out.set(x * w, spoon + thickness * bulk, s)
}

/** Hoja espatulada con volumen cerrado: haz y envés comparten borde redondeado. */
export function echeveriaLeaf(): BufferGeometry {
  const b = new MeshBuilder()
  const q = Math.PI / 2
  loft(b, ROWS, range(-q, q, 4), surface, (s, a) => [(Math.sin(a) + 1) / 2, s])
  loft(b, ROWS, range(q, 3 * q, 6), surface, (s, a) => [2 + (Math.sin(a) + 1) / 2, s])
  return b.build()
}

/** r = borde traslúcido, g = moteado, b = pruina intacta (falta a manchas, donde algo la rozó). */
export function echeveriaMaps(): LeafMaps {
  return bakeLeaf(256, (u, v) => {
    const a = Math.abs(u)
    const c = voronoi(u * 9, v * 16, 211)
    const rub = voronoi(u * 1.7 + 0.3, v * 2.4, 223)
    const streak = 0.5 + 0.5 * Math.sin(u * 26 + Math.sin(v * 7) * 1.5)
    const rim = Math.max(smoothstep(0.86, 0.99, a), smoothstep(0.9, 0.955, v) * smoothstep(0, 0.5, a + (v - 0.9) * 6))
    return { vein: rim, tone: 0.35 + c.tone * 0.4 + streak * 0.12, variegation: 1 - smoothstep(0.45, 0.95, rub.tone) * smoothstep(0.05, 0.5, rub.edge) * 0.55, height: 0.5 + streak * 0.03 + smoothstep(0, 0.4, c.edge) * 0.05 }
  }, 2)
}

const COLOR = /* glsl */ `
  float under = step(1.5, vFlora.x);
  vec2 at = vec2(vFlora.x - 2.0 * under, vFlora.y);
  mapUv = at;
  vec4 mask = texture2D(uLeafMask, at);
  float s = vFlora.z;
  float edge = mask.r;
  vec3 skin = mix(uDeep, uSkin, smoothstep(0.0, 0.5, s));
  skin = mix(skin, uYoung, vTone.z * 0.75);
  skin *= mix(vec3(0.9, 0.95, 0.95), vec3(1.07, 1.03, 1.02), vPhase) * (0.9 + 0.2 * mask.g);
  float bloom = mask.b * (0.42 + 0.4 * graze) * smoothstep(0.05, 0.45, s) * (1.0 - 0.35 * under);
  skin = mix(skin, uBloom, bloom);
  float blush = clamp(edge * 0.8 + smoothstep(0.9, 1.0, s) * 0.5 + under * smoothstep(0.55, 1.0, s) * 0.18, 0.0, 1.0);
  skin = mix(skin, uBlush, blush * 0.62);
  skin = mix(skin, uTip, smoothstep(0.952, 0.99, s) * 0.85);
  // Sed: pierde el azul, enrojece por el borde y amarillea desde la base.
  float dull = clamp(vTone.x + (mask.g - 0.5) * 0.3 * step(0.01, vTone.x), 0.0, 1.0);
  skin = mix(skin, mix(vec3(0.42, 0.36, 0.2), vec3(0.43, 0.27, 0.19), smoothstep(0.35, 1.0, s) * 0.8), dull * 0.72);
  // Al secarse queda como papel, desde la punta.
  float dry = smoothstep(0.0, 0.35, vTone.y * 1.35 - (1.0 - clamp(s * 0.7 + mask.g * 0.3, 0.0, 1.0)));
  vec3 paper = mix(vec3(0.15, 0.085, 0.045), vec3(0.36, 0.25, 0.15), clamp(mask.g * 0.9 + graze * 0.4, 0.0, 1.0)) * mix(0.7, 1.1, vPhase);
  flesh = mix(skin, paper, dry) * mix(0.42, 1.0, smoothstep(0.0, 0.42, s));
  rough = mix(mix(0.5, 0.72, mask.b), 0.92, dry);
  relief = 1.0 + dry * 3.0;
  floraThin = (0.25 + 0.75 * edge) * (1.0 - dry * 0.6);
`

export const echeveriaMaterial = (maps: LeafMaps, ghost: GhostTint): MeshPhysicalMaterial => succulentMaterial({
  name: 'echeveria',
  palette: { uDeep: '#5a6f60', uSkin: '#768f83', uYoung: '#94a890', uBloom: '#acbfba', uBlush: '#d6b0a8', uTip: '#a85e56' },
  color: COLOR, normalScale: 0.5, transmit: [0.55, 0.62, 0.4], wrap: 0.35,
}, maps, ghost)
