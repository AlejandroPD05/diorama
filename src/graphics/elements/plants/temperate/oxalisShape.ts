import type { BufferGeometry } from 'three'
import { lerp, smoothstep } from '@/core/math'
import { MeshBuilder } from '../../core/leafGeometry'
import { bakeLeaf, line, voronoi, type LeafMaps } from '../../core/textures'

const HALF = 0.56
const NOTCH = 0.815

/** Folíolo en corazón invertido, plegable por el nervio. Estrechado hace de pétalo: también es obovado y escotado. */
export function oxalisLeaflet(): BufferGeometry {
  const outer: [number, number][] = [[0, 0], [0.13, 0.17], [0.28, 0.37], [0.42, 0.56], [0.53, 0.73], [0.558, 0.85], [0.53, 0.94], [0.44, 0.99], [0.32, 1], [0.19, 0.965], [0.075, 0.895], [0, NOTCH]]
  const inner = [0, 0.13, 0.28, 0.42, 0.55, 0.65, 0.71, 0.755, 0.785, 0.803, 0.811, NOTCH]
  const b = new MeshBuilder()
  const cols = 2
  for (const side of [1, -1]) {
    const start = b.positions.length / 3
    outer.forEach(([ox, oz], r) => {
      for (let c = 0; c <= cols; c++) {
        const t = c / cols
        const x = ox * t
        const z = lerp(inner[r]!, oz, t)
        // Media lámina suavemente abombada; el borde de los lóbulos vence hacia abajo.
        const y = 0.16 * x - 0.42 * x * x - 0.07 * smoothstep(0.75, 1, z) * t
        b.vertex(x * side, y, z, (x * side) / HALF / 2 + 0.5, z)
      }
    })
    b.grid(start, outer.length, cols + 1, side < 0)
  }
  return b.build()
}

/** Limbo tierno de nervios finos en abanico. El canal de variegado guarda las venas lila del pétalo. */
export function oxalisMaps(): LeafMaps {
  return bakeLeaf(256, (u, v) => {
    const a = Math.abs(u) * HALF
    const mid = line(a, 0.01 * (1.1 - v), 0.014) * smoothstep(NOTCH + 0.02, NOTCH - 0.08, v)
    const phase = (v - a * 1.05 + a * a * 0.5) * 7 + (u > 0 ? 0.5 : 0)
    const f = Math.abs(phase - Math.round(phase)) / 7
    const side = line(f, 0.003, 0.012) * smoothstep(0.55, 0.3, a)
    const c = voronoi(u * 9, v * 9, 211)
    const net = line(c.edge, 0.01, 0.12)
    // Rayos desde la uña del pétalo, que se bifurcan y se borran antes del margen.
    const angle = Math.atan2(u * 0.6, v + 0.12)
    const split = angle * 15 + Math.sin(v * 9 + u * 4) * 0.12
    const ray = line(Math.abs(split - Math.round(split)), 0.05, 0.16) * smoothstep(0.98, 0.55, v) * smoothstep(0.02, 0.14, v)
    return { vein: Math.max(mid, side * 0.26, net * 0.12), tone: c.tone * 0.16 + 0.36 + 0.1 * Math.sin(v * 5 + u * 3), variegation: ray, height: 0.8 - mid * 0.55 - side * 0.25 + Math.sin(u * 4 + v * 5) * 0.05 }
  }, 2.2)
}

/** Las instancias con fase por encima de 1.5 son pétalos: blancos, veteados de lila y amarillos en la uña. */
export const PETAL_PHASE = 2
export const OXALIS_FINISH = /* glsl */ `
  if (vPhase > 1.5) {
    // El pétalo es obovado: se recortan los lóbulos del corazón y queda apenas escotado.
    float half_ = abs(leafUv.x - 0.5) * 1.12;
    if (leafUv.y > 0.865 - 0.95 * half_ * half_) discard;
    vec3 petal = mix(vec3(0.8, 0.77, 0.79), vec3(0.34, 0.16, 0.42), leafMask.b * 0.75);
    petal = mix(petal, vec3(0.72, 0.6, 0.12), smoothstep(0.17, 0.05, leafUv.y));
    petal = mix(petal, vec3(0.3, 0.2, 0.11), clamp(vTone.y * 1.2, 0.0, 1.0));
    diffuseColor.rgb = petal * mix(0.2, 1.0, vTone.w);
    // La luz transmitida lleva el verde de la hoja: en el pétalo se atenúa para que siga blanco.
    floraThin = 0.3;
  }
`
