import type { BufferGeometry } from 'three'
import { clamp01, smoothstep } from '@/core/math'
import { MeshBuilder } from '../../core/leafGeometry'
import { bakeLeaf, line, voronoi, type LeafMaps } from '../../core/textures'

const HALF = 0.64
const BACK = 0.25

/** Nervios principales de media hoja: lóbulo central, lateral y basal. */
const AXES: [number, number][] = [[0, 1], [0.62, 0.45], [0.5, -0.1]]

/** Contorno de media hoja, del ápice al seno del pecíolo. El tercer valor es lo que se levanta el limbo (1 = seno). */
const OUTLINE: [number, number, number][] = [
  [0, 1, 0], [0.075, 0.885, 0.1], [0.155, 0.745, 0.35], [0.218, 0.6, 0.7], [0.245, 0.47, 1], [0.36, 0.5, 0.6], [0.5, 0.497, 0.25],
  [0.62, 0.45, 0], [0.58, 0.315, 0.3], [0.49, 0.18, 0.75], [0.43, 0.075, 1], [0.465, 0.0, 0.5], [0.5, -0.1, 0],
  [0.39, -0.2, 0.3], [0.245, -0.24, 0.5], [0.1, -0.185, 0.6], [0.02, -0.05, 0.3],
]

/** Hoja juvenil de hiedra: abanico desde el pecíolo, con los senos levantados y las puntas vencidas. */
export function ivyLeaf(): BufferGeometry {
  const b = new MeshBuilder()
  const rim = [...OUTLINE.map(([x, z, up]) => [-x, z, up] as const).reverse(), ...OUTLINE.slice(1)]
  const put = (x: number, z: number, y: number) => b.vertex(x, y, z, x / HALF / 2 + 0.5, (z + BACK) / (1 + BACK))
  put(0, 0, 0)
  const rings = [0.52, 1]
  for (const t of rings) {
    rim.forEach(([x, z, up], k) => {
      const r = Math.hypot(x, z) * t
      put(x * t, z * t, 0.115 * up * t * t - 0.17 * r * r + 0.014 * Math.sin(k * 2.4) * t)
    })
  }
  const n = rim.length
  for (let k = 0; k < n - 1; k++) {
    b.indices.push(0, 1 + k, 2 + k)
    b.quad(1 + k, 1 + n + k, 2 + n + k, 2 + k)
  }
  return b.build()
}

/** Nerviación palmada pálida: tres nervios por mitad, sus ramas y una red fina que se pierde hacia el margen. */
export function ivyMaps(): LeafMaps {
  return bakeLeaf(512, (u, v) => {
    const wob = Math.sin(v * 27 + u * 9) * 0.004 + Math.sin(u * 21 - v * 13) * 0.004
    const x = Math.abs(u) * HALF + wob
    const z = v * (1 + BACK) - BACK + wob
    let main = 0
    let nearest = 9
    let along = 0, across = 0, reach = 1
    for (const [ax, az] of AXES) {
      const l = Math.hypot(ax, az)
      const t = (x * ax + z * az) / l
      // El nervio lateral no es recto: se comba hacia el ápice.
      const d = Math.abs((x * az - z * ax) / l) + (ax > 0 ? 0.02 * Math.sin(clamp01(t / l) * Math.PI) : 0) * 0.4
      const angular = d / Math.max(0.02, t)
      if (t > 0) main = Math.max(main, line(d, 0.0075 * (1.15 - t / l), 0.0075) * smoothstep(l * 1.02, l * 0.9, t))
      if (t > 0 && angular < nearest) {
        nearest = angular
        along = t
        across = d
        reach = l
      }
    }
    const phase = (along - across * 0.95) * 8.5 + (u > 0 ? 0.4 : 0) + reach * 3
    const f = Math.abs(phase - Math.round(phase)) / 8.5
    const side = line(f, 0.0016, 0.0075) * smoothstep(0.05, 0.16, along) * smoothstep(0.3, 0.12, across)
    const net = voronoi(u * 11, v * 11, 131)
    const fine = voronoi(u * 26, v * 26, 137)
    const mesh = line(net.edge, 0.004, 0.08) * 0.2
    const vein = Math.max(main, side * 0.36, mesh, line(fine.edge, 0.004, 0.12) * 0.08)
    // El verde es más claro junto a los nervios principales.
    const halo = smoothstep(0.05, 0, Math.min(across, f * 2.4 + 0.012))
    return { vein, tone: net.tone * 0.55 + fine.tone * 0.35 + 0.05, variegation: halo, height: 0.75 - main * 0.6 - side * 0.35 - mesh * 0.3 + smoothstep(0, 0.35, net.edge) * 0.16 }
  }, 2.6)
}
