import type { BufferGeometry } from 'three'
import { clamp01, lerp, smoothstep } from '@/core/math'
import { MeshBuilder } from '../../core/leafGeometry'
import { bakeLeaf, line, voronoi, type LeafMaps } from '../../core/textures'

/** Donde acaba el pecíolo y empieza la lámina (fracción de la longitud total). */
const PETIOLE = 0.17
const HALF = 0.088

/** Semiancho de la cinta: casi constante, máximo pasada la mitad y remate en punta roma. */
const strap = (z: number) => {
  const t = clamp01((z - PETIOLE) / (1 - PETIOLE))
  return HALF * lerp(0.84, 1, smoothstep(0, 0.45, t)) * Math.pow(1 - Math.pow(t, 3.2), 0.68)
}

/** Fronde entera: cinta de base acorazonada y margen ondulado, con el raquis marcado por el envés. */
export function hartstongueFrond(): BufferGeometry {
  const b = new MeshBuilder()
  const sides = 4
  const tube = 9
  for (let r = 0; r <= tube; r++) {
    const s = r / tube
    const radius = lerp(0.0115, 0.0016, Math.pow(s, 0.7))
    for (let c = 0; c <= sides; c++) {
      const a = (c / sides) * Math.PI * 2 + Math.PI / 4
      b.vertex(Math.sin(a) * radius, Math.cos(a) * radius - radius * (s > PETIOLE ? 1 : 0.7), s, 2.5, s)
    }
  }
  b.grid(0, tube + 1, sides + 1)

  // Las primeras filas trazan las aurículas, que retroceden a ambos lados del pecíolo.
  const auricle: [number, number, number][] = [
    [0.004, PETIOLE - 0.002, PETIOLE], [0.026, PETIOLE - 0.034, PETIOLE + 0.004], [0.056, PETIOLE - 0.042, PETIOLE + 0.012],
    [0.081, PETIOLE - 0.016, PETIOLE + 0.024], [0.086, PETIOLE + 0.026, PETIOLE + 0.042],
  ]
  const rows: [number, number, number][] = [...auricle]
  const body = 34
  for (let r = 0; r <= body; r++) {
    // Más filas hacia el ápice para que la punta salga redondeada.
    const z = lerp(PETIOLE + 0.065, 1, 1 - Math.pow(1 - r / body, 1.18))
    rows.push([Math.max(0.0015, strap(z)), z, z])
  }
  const cols = 3
  for (const side of [1, -1]) {
    const start = b.positions.length / 3
    for (const [ox, oz, iz] of rows) {
      for (let c = 0; c <= cols; c++) {
        const t = c / cols
        const x = ox * t
        const z = lerp(iz, oz, t)
        const calm = smoothstep(1, 0.86, z) * lerp(0.75, 1.15, 0.5 + 0.5 * Math.sin(z * 9 + side * 1.7))
        const wave = Math.sin(z * Math.PI * 2 * 5.4 + side * 0.9 + Math.sin(z * 7) * 0.8)
        const y = 0.34 * x - 2.6 * x * x + wave * calm * 0.27 * ox * t * t
        b.vertex(x * side, y, z, (side * t + 1) / 2, clamp01((lerp(iz, oz, t * 0.5) - PETIOLE) / (1 - PETIOLE)))
      }
    }
    b.grid(start, rows.length, cols + 1, side < 0)
  }
  return b.build()
}

const VEINS = 58
const SORI = 27

/** Nervios laterales finos, paralelos y ahorquillados. El canal de variegado guarda los soros lineales del envés. */
export function hartstongueMaps(): LeafMaps {
  return bakeLeaf(512, (u, v) => {
    const a = Math.abs(u)
    const flip = u > 0 ? 0.5 : 0
    const slope = a * 0.045 + a * a * 0.012
    const phase = (v - slope) * VEINS + flip
    const f = Math.abs(phase - Math.round(phase))
    // Cada nervio se bifurca cerca del raquis: dos ramas que se separan hasta quedar equidistantes.
    const split = 0.25 * smoothstep(0.12, 0.5, a)
    const vein = line(Math.abs(f - split), 0.035, 0.16) * smoothstep(1, 0.86, a)
    const mid = line(a, 0.045 * (1.15 - v * 0.7), 0.035)
    const c = voronoi(u * 5, v * 24, 307)
    const row = (v - slope) * SORI + flip
    const id = Math.round(row)
    const from = 0.24 + 0.1 * Math.abs(Math.sin(id * 12.9 + flip * 5))
    const to = 0.72 + 0.12 * Math.sin(id * 7.3 + flip * 9)
    const sorus = line(Math.abs(row - id), 0.12, 0.08) * smoothstep(from - 0.03, from + 0.03, a) * smoothstep(to + 0.04, to - 0.03, a) * smoothstep(0.1, 0.2, v) * smoothstep(0.97, 0.9, v)
    return { vein: Math.max(mid, vein * 0.3), tone: 0.3 + c.tone * 0.3 + 0.1 * Math.sin(v * 23 + u * 3), variegation: sorus, height: 0.8 - mid * 0.7 - vein * 0.22 + sorus * 0.12 }
  }, 2.4)
}

/** Raquis pardo que verdea hacia la punta, soros canela solo en el envés de frondes hechas y corona en penumbra. */
export const HARTSTONGUE_FINISH = /* glsl */ `
  vec3 rachis = mix(vec3(0.085, 0.043, 0.024), vec3(0.2, 0.2, 0.085), smoothstep(0.12, 0.55, vFlora.y));
  rachis = mix(rachis, vec3(0.3, 0.24, 0.09), vTone.x * 0.7);
  rachis = mix(rachis, vec3(0.1, 0.06, 0.035), vTone.y);
  diffuseColor.rgb = mix(diffuseColor.rgb, rachis * mix(0.2, 1.0, vTone.w), isStem);
  if (!gl_FrontFacing) {
    float ripe = leafMask.b * smoothstep(0.42, 0.12, vTone.z) * (1.0 - isStem);
    vec3 rust = mix(vec3(0.12, 0.058, 0.026), vec3(0.22, 0.115, 0.05), mottle);
    diffuseColor.rgb = mix(diffuseColor.rgb, rust * mix(0.3, 1.0, vTone.w), ripe * 0.92);
    floraThin *= 1.0 - ripe * 0.8;
  }
  diffuseColor.rgb *= mix(0.5, 1.0, smoothstep(0.0, 0.3, vFlora.z));
`
