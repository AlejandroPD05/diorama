import type { BufferGeometry, MeshPhysicalMaterial } from 'three'
import { clamp01, lerp, smoothstep } from '@/core/math'
import { hash32 } from '@/core/rng'
import { MeshBuilder } from '../../core/leafGeometry'
import type { GhostTint } from '../../core/materials'
import { bakeLeaf, voronoi, type LeafMaps } from '../../core/textures'
import { loft, range, type Surface } from './loft'
import { succulentMaterial } from './material'

const ROWS = [0, 0.025, 0.12, 0.23, 0.35, 0.48, 0.61, 0.73, 0.84, 0.93, 1]
const BANDS = 21

const halfWidth = (s: number) => 0.128 * Math.pow(Math.max(0, 1 - Math.pow(s, 1.35)), 0.86) * lerp(0.86, 1, smoothstep(0, 0.2, s)) * Math.sqrt(clamp01(0.02 + s / 0.03)) + 0.0025

const surface: Surface = (s, a, out) => {
  const w = halfWidth(s)
  const x = Math.sin(a), c = Math.cos(a)
  // Cara interior casi plana; la exterior, muy convexa y en quilla hacia la punta.
  const keel = lerp(1, 0.72, smoothstep(0.4, 1, s))
  const y = c > 0 ? 0.2 * w * c : 0.82 * w * -Math.pow(-c, keel)
  return out.set(x * w, y + 0.16 * w * x * x, s)
}

/** Hoja rígida, triangular y gruesa, de volumen cerrado también en la base, que queda a la vista al secarse. */
export function haworthiaLeaf(): BufferGeometry {
  const b = new MeshBuilder()
  const q = Math.PI / 2
  loft(b, ROWS, range(-q, q, 4), surface, (s, a) => [(Math.sin(a) + 1) / 2, s])
  // En el envés la coordenada sigue el arco: así los tubérculos no se estiran en los flancos.
  loft(b, ROWS, range(q, 3 * q, 6), surface, (s, a) => [3 - (a - q) / Math.PI, s])
  return b.build()
}

/**
 * r = tubérculos de la cara exterior, en bandas transversales; b = los pocos y sueltos de la interior; g = moteado.
 * El relieve es el de la cara exterior.
 */
export function haworthiaMaps(): LeafMaps {
  const rnd = (i: number, j: number, k: number) => hash32(313 + k, i, j) / 4294967296
  return bakeLeaf(512, (u, v) => {
    const c = voronoi(u * 8, v * 22, 307)
    let band = 0
    const row = Math.pow(v, 0.94) * BANDS + 0.18 * Math.sin(u * 3.1 + Math.floor(v * BANDS)) - u * u * 0.35
    for (const j of [Math.floor(row), Math.floor(row) + 1]) {
      const reach = lerp(0.97, 0.8, rnd(j, 0, 1))
      const beads = lerp(7, 4, v)
      const x = (u * 0.5 + 0.5) * beads + rnd(j, 1, 2)
      const cell = Math.floor(x)
      const long = lerp(0.5, 0.78, rnd(j, cell, 3))
      const dx = Math.max(0, Math.abs(x - cell - 0.5) - long * 0.62) / 0.34
      const dy = (row - j - (rnd(j, cell, 4) - 0.5) * 0.24) / lerp(0.17, 0.3, rnd(j, cell, 5))
      const bead = clamp01(1.15 - Math.hypot(dx * 1.5, dy)) * smoothstep(reach + 0.05, reach - 0.08, Math.abs(u))
      band = Math.max(band, smoothstep(0.05, 0.5, bead) * (rnd(j, cell, 6) > 0.09 ? 1 : 0))
    }
    band *= smoothstep(0.015, 0.06, v)
    const sx = u * 3.5 + 3.5, sy = v * 15
    const ci = Math.floor(sx), cj = Math.floor(sy)
    const dot = v < 0.7 && rnd(ci, cj, 8) > 0.72 ? clamp01(1 - Math.hypot(sx - ci - 0.3 - 0.4 * rnd(ci, cj, 9), (sy - cj - 0.5) * 0.9) / 0.26) : 0
    return { vein: band, tone: c.tone, variegation: smoothstep(0, 0.6, dot), height: band * 0.9 + c.tone * 0.03 }
  }, 3.4)
}

const COLOR = /* glsl */ `
  float outer = step(1.5, vFlora.x);
  vec2 at = vec2(vFlora.x - 2.0 * outer, vFlora.y);
  mapUv = at;
  vec4 mask = texture2D(uLeafMask, at);
  float s = vFlora.z;
  float bead = mix(mask.b * 0.75, mask.r, outer);
  vec3 skin = mix(uDeep, uSkin, smoothstep(0.0, 0.85, s) * 0.8 + 0.2 * mask.g);
  skin = mix(skin, uYoung, vTone.z * 0.65 + (1.0 - outer) * 0.18);
  skin *= mix(vec3(0.88, 0.94, 0.92), vec3(1.1, 1.05, 1.0), vPhase) * (0.88 + 0.24 * mask.g);
  // Estrés: la clorofila se retira y queda el pardo rojizo de las puntas.
  float bronze = clamp(smoothstep(0.86, 1.0, s) * 0.55 + vTone.x * (0.35 + 0.65 * smoothstep(0.1, 0.95, s)), 0.0, 1.0);
  skin = mix(skin, uBronze, bronze * 0.8);
  vec3 pearl = mix(uPearl, uPearl * vec3(0.92, 0.84, 0.7), vTone.x * 0.6);
  skin = mix(skin, pearl, bead * 0.92);
  float dry = smoothstep(0.0, 0.3, vTone.y * 1.3 - (1.0 - clamp(s * 0.75 + mask.g * 0.25, 0.0, 1.0)));
  vec3 straw = mix(vec3(0.17, 0.1, 0.055), vec3(0.4, 0.29, 0.17), clamp(mask.g * 0.6 + bead * 0.4, 0.0, 1.0)) * mix(0.68, 1.12, vPhase);
  flesh = mix(skin, straw, dry) * mix(0.42, 1.0, smoothstep(0.0, 0.3, s));
  rough = mix(mix(0.42 + mask.g * 0.12, 0.6, bead), 0.9, dry);
  relief = outer;
  floraThin = 0.25 * (1.0 - dry);
`

export const haworthiaMaterial = (maps: LeafMaps, ghost: GhostTint): MeshPhysicalMaterial => succulentMaterial({
  name: 'haworthia',
  palette: { uDeep: '#2f402f', uSkin: '#465b42', uYoung: '#708360', uBronze: '#80553a', uPearl: '#e2e0cf' },
  color: COLOR, normalScale: 0.9, transmit: [0.4, 0.5, 0.2], wrap: 0.18,
}, maps, ghost)
