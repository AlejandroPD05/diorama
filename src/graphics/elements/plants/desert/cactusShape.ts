import { Vector3, type BufferGeometry, type MeshPhysicalMaterial } from 'three'
import { lerp } from '@/core/math'
import { createRng } from '@/core/rng'
import { MeshBuilder } from '../../core/leafGeometry'
import type { GhostTint } from '../../core/materials'
import { bakeLeaf, voronoi, type LeafMaps } from '../../core/textures'
import { loft, range, spine } from './loft'
import { succulentMaterial } from './material'

/** Valores de `young` por encima de 1: la misma pieza hace de pétalo o de estambres. */
export const PETAL = 2
export const STAMEN = 3

const RADIALS = 16

/**
 * Un tubérculo con su aréola: cono romo de radio 1 y altura 1, cojín de lana, estrella de espinas radiales y dos
 * centrales, la inferior en gancho. uv.x: 0–1 carne, 2 radial, 2.5 central, 4 lana.
 */
export function cactusTubercle(): BufferGeometry {
  const b = new MeshBuilder()
  const rng = createRng(7331)
  const ring = range(0, Math.PI * 2, 6)
  const radius = (s: number) => (s < 0 ? 1.08 : lerp(1.02, 0.34, Math.pow(s / 0.95, 1.5)))
  loft(b, [-0.45, 0.5, 0.95], ring, (s, a, out) => out.set(Math.sin(a) * radius(s), Math.cos(a) * radius(s), s), (s, a) => [a / (Math.PI * 2), s])
  // El cojín de lana remata el cono: así no hace falta tapa.
  const top = b.vertex(0, 0, 1.14, 4, 1)
  b.normals.push(0, 0, 1)
  for (const a of ring) {
    b.vertex(Math.sin(a) * 0.4, Math.cos(a) * 0.4, 0.9, 4, 0)
    b.normals.push(Math.sin(a) * 0.75, Math.cos(a) * 0.75, 0.66)
  }
  for (let i = 0; i < 6; i++) b.indices.push(top, top + 2 + i, top + 1 + i)
  const from = new Vector3(), to = new Vector3(), side = new Vector3(), normal = new Vector3()
  for (let i = 0; i < RADIALS; i++) {
    const a = ((i + rng.range(-0.25, 0.25)) / RADIALS) * Math.PI * 2
    const length = rng.range(1.25, 1.7)
    from.set(Math.sin(a) * 0.12, Math.cos(a) * 0.12, 1.02)
    to.set(Math.sin(a) * length, Math.cos(a) * length, 1.02 + rng.range(0.12, 0.5))
    side.set(Math.cos(a), -Math.sin(a), 0)
    normal.set(Math.sin(a) * 0.35, Math.cos(a) * 0.35, 0.93)
    spine(b, from, to, 0.045, side, normal, 2)
  }
  // Centrales: la recta apunta arriba; el gancho sale al frente y vuelve hacia abajo.
  const joint = new Vector3(0.1, 0.35, 2.05)
  spine(b, from.set(0, 0, 1), to.set(-0.3, 0.9, 1.95), 0.06, side.set(1, 0.3, 0), normal.set(0, -0.5, 0.86), 2.5)
  spine(b, from.set(0.02, 0, 1), joint, 0.06, side.set(1, 0, 0), normal.set(0, -0.6, 0.8), 2.5)
  spine(b, joint.clone().add(new Vector3(0, -0.04, -0.06)), to.set(0.12, -0.1, 2.02), 0.055, side.set(1, 0.2, 0), normal, 2.5, new Vector3(0, 0.12, 0.2))
  return b.build()
}

/** g = moteado de la epidermis; b = puntitos de cera; el relieve arruga la piel seca. */
export function cactusMaps(): LeafMaps {
  return bakeLeaf(128, (u, v) => {
    const c = voronoi(u * 5, v * 5, 401)
    const f = voronoi(u * 13, v * 13, 409)
    const wrinkle = 0.5 + 0.5 * Math.sin(v * 44 + Math.sin(u * 9) * 2.2)
    return { vein: wrinkle, tone: c.tone * 0.6 + f.tone * 0.4, variegation: f.edge < 0.12 ? 0 : f.tone > 0.8 ? 1 : 0, height: wrinkle }
  }, 1.5)
}

const COLOR = /* glsl */ `
  float part = floor(vFlora.x * 0.5 + 0.001);
  float h = clamp(vFlora.z, 0.0, 1.1);
  float dry = clamp(vTone.y * 1.1, 0.0, 1.0);
  vec4 mask = texture2D(uLeafMask, fract(vFlora.xy));
  float grown = clamp(vTone.z, 0.0, 1.0);
  if (vTone.z > 1.5) {
    if (part > 0.5 && part < 1.5) discard;
    float stripe = 1.0 - smoothstep(0.0, 0.16, abs(fract(vFlora.x * 2.0 + 0.5) - 0.5));
    vec3 petal = mix(uPetal * vec3(0.5, 0.42, 0.4), uPetal, smoothstep(0.05, 0.6, h));
    petal = mix(petal, uPetal * vec3(0.72, 0.38, 0.58), stripe * 0.75);
    petal *= mix(vec3(0.9, 0.82, 0.88), vec3(1.05, 1.15, 1.1), vPhase);
    flesh = vTone.z > 2.5 ? mix(vec3(0.42, 0.24, 0.05), vec3(0.85, 0.68, 0.24), smoothstep(0.1, 1.0, h)) : petal;
    rough = 0.55;
    relief = 0.0;
    floraThin = 1.0;
  } else if (part < 0.5) {
    vec3 skin = mix(uDeep, uSkin, smoothstep(-0.1, 0.9, h));
    skin = mix(skin, uYoung, grown * 0.6 + smoothstep(0.55, 1.0, h) * 0.22);
    skin *= mix(vec3(0.92, 0.96, 0.95), vec3(1.08, 1.04, 1.0), vPhase) * (0.88 + 0.24 * mask.g);
    skin = mix(skin, uYoung * 1.2, mask.b * 0.2);
    // Apagado: gris oliva con sombra rojiza, no el amarillo limpio de una hoja.
    skin = mix(skin, mix(vec3(0.19, 0.17, 0.085), vec3(0.32, 0.29, 0.16), mask.g) * mix(vec3(1.0), vec3(1.15, 0.85, 0.75), vPhase), vTone.x * 0.8);
    vec3 cork = mix(vec3(0.1, 0.058, 0.03), vec3(0.3, 0.2, 0.115), clamp(mask.g * 0.7 + h * 0.4, 0.0, 1.0));
    flesh = mix(skin, cork, smoothstep(0.0, 0.7, dry + (mask.g - 0.5) * 0.4 * step(0.01, dry)));
    // Las axilas quedan en penumbra entre tubérculos.
    flesh *= mix(0.16, 1.0, smoothstep(0.0, 0.75, h));
    rough = mix(0.5, 0.9, max(dry, vTone.x * 0.6));
    relief = max(vTone.x, dry);
    floraThin = 0.25;
  } else if (part < 1.5) {
    float central = step(2.4, vFlora.x);
    vec3 radial = mix(uSpine * 0.82, uSpine, vFlora.y);
    vec3 hook = mix(uHook * 1.9, uHook, smoothstep(0.0, 0.7, vFlora.y));
    flesh = mix(radial, hook, central) * mix(vec3(1.0), vec3(0.62, 0.52, 0.42), dry * 0.8);
    rough = 0.45;
    bristle = 1.0;
    floraThin = 1.0;
  } else {
    flesh = uWool * mix(0.72, 1.0, vFlora.y) * (0.85 + 0.3 * mask.g) * mix(vec3(1.0), vec3(0.6, 0.5, 0.4), dry * 0.8);
    rough = 0.95;
    bristle = 1.0;
    floraThin = 0.8;
  }
`

export const cactusMaterial = (maps: LeafMaps, ghost: GhostTint): MeshPhysicalMaterial => succulentMaterial({
  name: 'cactus',
  palette: { uDeep: '#3b4b36', uSkin: '#667a5c', uYoung: '#97a67e', uSpine: '#f1ece0', uHook: '#6d3a22', uWool: '#ece6d6', uPetal: '#e3a3bd' },
  color: COLOR, normalScale: 0.9, transmit: [0.5, 0.42, 0.34], wrap: 0.3,
}, maps, ghost)
