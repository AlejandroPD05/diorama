import { Vector3 } from 'three'
import { clamp01, lerp, smoothstep } from '@/core/math'
import { chance, emitLeaf, emitStem } from '../../core/emit'
import type { PlantContext } from '../context'
import { envelopeLength, GOLDEN, leafTone, UP, type LeafTone, type PlantBuilder } from '../context'

const SHOOTS = 44
const BLADES = 8
const CULMS = 4
/** Tramos de la caña: fracción de longitud y giro. Casi recta abajo, cabeceante entre las espigas. */
const CULM_PARTS: [number, number][] = [[0.44, 0.1], [0.24, 0.22], [0.14, 0.42], [0.1, 0.55], [0.08, 0.5]]
const p = new Vector3()
const lp = new Vector3()
const dir = new Vector3()
const up = new Vector3()
const ld = new Vector3()
const out = new Vector3()
const out2 = new Vector3()
const dir2 = new Vector3()
const axis = new Vector3()
const start = new Vector3()
const tone: LeafTone = { yellow: 0, brown: 0, fallen: false }

/** Cárice: macolla de muchos renuevos. Cada uno abre sus hojas en tres filas, las viejas largas y vencidas por fuera. */
export const buildSedge: PlantBuilder = (c) => {
  const { seed, scale } = c.el
  const { wilt, collapse } = c.vigor
  const size = c.v.size
  const tuft = 0.085 * scale * lerp(0.45, 1, size)
  for (let k = 0; k < SHOOTS; k++) {
    const shootBirth = 0.8 * (k / SHOOTS) - 0.14
    if (size <= shootBirth) break
    // Los renuevos nuevos salen por el borde: la mata engorda hacia fuera.
    const radial = Math.sqrt((k + 0.5) / SHOOTS)
    const yaw = k * GOLDEN + chance(seed, k, 1) * 0.6
    const cx = Math.cos(yaw) * radial * tuft, cz = Math.sin(yaw) * radial * tuft
    const spin = chance(seed, k, 2) * Math.PI * 2
    for (let j = 0; j < BLADES; j++) {
      const birth = shootBirth + j * 0.036
      const g = smoothstep(0, 1, (size - birth) / 0.2)
      if (g <= 0.03) break
      const id = k * 16 + j
      const age = clamp01((size - birth) / 0.7)
      leafTone(c, id, age, tone)
      if (tone.fallen) continue
      const r = chance(seed, id, 3), r2 = chance(seed, id, 4), r3 = chance(seed, id, 5)
      const turn = spin + j * 2.19 + (r - 0.5) * 0.7
      // La hoja sale en su fila, pero la mata entera la empuja hacia fuera.
      let dx = Math.cos(turn) + Math.cos(yaw) * radial * 1.15, dz = Math.sin(turn) + Math.sin(yaw) * radial * 1.15
      const dl = Math.hypot(dx, dz) || 1
      dx /= dl
      dz /= dl
      const openness = clamp01(lerp(age, r2, 0.62) * lerp(0.8, 1.1, radial))
      const elevation = lerp(1.53, 1.12, openness) + (r - 0.5) * 0.16 - wilt * 0.22 - collapse * 0.5
      const arch = lerp(0.45, 1.75, openness) + r3 * 0.5 + wilt * 0.75
      const reach = envelopeLength(elevation, arch, c.radius * 0.98 - tuft * radial, c.height * 0.92)
      const length = Math.min(reach, c.height * 1.3) * lerp(0.68, 1.04, r3) * lerp(0.22, 1, g) * (1 - collapse * 0.15)
      p.set(cx, -0.015, cz)
      c.toWorld(p).add(c.origin)
      dir.set(dx * Math.cos(elevation), Math.sin(elevation), dz * Math.cos(elevation))
      c.toWorld(dir)
      up.copy(UP).addScaledVector(dir, -dir.y)
      up.x += (r2 - 0.5) * 0.5
      up.z += (r3 - 0.5) * 0.5
      emitLeaf(c.leaves, c.h, {
        p, dir, up, length, width: lerp(0.95, 1.5, r) * lerp(0.7, 1, g) * (scale * 0.8) / Math.max(0.12, length) * lerp(0.75, 1, size),
        arch, curl: 0.15 + r2 * 0.6 + wilt * 0.6,
        // Al perder agua la lámina se cierra por la quilla y queda como un hilo.
        fold: -0.12 - wilt * 0.62 - tone.brown * 0.3, phase: r, yellow: tone.yellow, brown: Math.max(tone.brown, smoothstep(0.72, 1, age) * r2 * 0.34),
        young: clamp01((1 - g) * 0.7 + (1 - age) * 0.4 + r3 * 0.2), light: lerp(1, 0.62, openness) + r * 0.25, baseY: c.origin.y, sway: 1,
      })
    }
  }
  buildCulms(c)
}

/** Cañas en flor: asoman sobre la mata, cabecean y dejan colgar espigas laxas de pedúnculos como hilos. */
function buildCulms(c: PlantContext): void {
  const { seed, scale } = c.el
  const { wilt, collapse } = c.vigor
  const vigour = smoothstep(0.4, 0.8, c.v.health) * (1 - c.v.dead)
  for (let i = 0; i < CULMS; i++) {
    const birth = 0.62 + i * 0.05
    const g = smoothstep(birth, birth + 0.2, c.v.size) * vigour
    if (g <= 0.04) continue
    const r = chance(seed, i, 70), r2 = chance(seed, i, 71)
    const yaw = i * GOLDEN + r * 0.9 + 1.1
    out.set(Math.cos(yaw), 0, Math.sin(yaw))
    c.toWorld(out)
    const lean = lerp(0.03, 0.17, r2) + wilt * 0.2 + collapse * 0.6
    const length = c.height * lerp(1.02, 1.1, r2) * lerp(0.3, 1, g)
    p.copy(out).multiplyScalar(0.035 * scale).add(c.origin)
    dir.copy(out).multiplyScalar(Math.sin(lean)).addScaledVector(UP, Math.cos(lean))
    CULM_PARTS.forEach(([share, bend], j) => {
      up.copy(out).multiplyScalar(-1).addScaledVector(UP, 0.6)
      const r0 = 0.0046 * scale * lerp(1, 0.42, j / CULM_PARTS.length)
      emitStem(c.stems, {
        p, dir, up, length: length * share, arch: bend * lerp(0.85, 1.2, r) * (1 + wilt * 0.6), r0, r1: r0 * 0.86, phase: r, yellow: c.vigor.yellow * 0.8, brown: c.vigor.brown,
        woody: 0.05, light: 0.95, baseY: c.origin.y, sway: 0,
      })
      const last = j === CULM_PARTS.length - 1
      const id = i * 8 + j
      lp.copy(p)
      if (last) ld.copy(dir)
      else {
        // Pedúnculo: sale hacia arriba y el peso de la espiga lo vence.
        const a = yaw + (j % 2 ? 1 : -1) * lerp(0.5, 1.6, chance(seed, id, 72))
        ld.set(Math.cos(a), 0, Math.sin(a))
        c.toWorld(ld)
        ld.multiplyScalar(0.6).addScaledVector(dir, 0.7).normalize()
        const hang = 0.05 * scale * lerp(0.7, 1.2, chance(seed, id, 73)) * g
        for (let half = 0; half < 2; half++) {
          up.copy(UP).addScaledVector(ld, 0.4)
          emitStem(c.stems, {
            p: lp, dir: ld, up, length: hang, arch: half ? 1.25 : 0.95, r0: 0.0019 * scale, r1: 0.0017 * scale, phase: r,
            yellow: c.vigor.yellow * 0.8, brown: c.vigor.brown, woody: 0.05, light: 0.95, baseY: c.origin.y, sway: 0,
          })
        }
      }
      spike(c, id, last, g)
    })
  }
}

/** Espiga desde `lp` hacia `ld`: utrículos en espiral, o escamas pardas apretadas si es la masculina de la punta. */
function spike(c: PlantContext, id: number, male: boolean, g: number): void {
  const { seed, scale } = c.el
  const n = male ? 6 : 13
  const step = 0.0115 * scale * lerp(0.4, 1, g)
  start.copy(lp)
  emitStem(c.stems, {
    p: lp, dir: axis.copy(ld), up: UP, length: step * n, arch: 0, r0: 0.0022 * scale, r1: 0.0014 * scale, phase: 0.5, yellow: 0.3, brown: c.vigor.brown,
    woody: 0.1, light: 0.9, baseY: c.origin.y, sway: 0,
  })
  for (let q = 0; q < n; q++) {
    const a = q * 2.4 + id
    const r = chance(seed, id * 32 + q, 74)
    out2.set(Math.cos(a), Math.sin(a * 1.7) * 0.4, Math.sin(a))
    out2.addScaledVector(ld, -out2.dot(ld)).normalize()
    dir2.copy(ld).addScaledVector(out2, male ? 0.16 : 0.42).normalize()
    lp.copy(start).addScaledVector(ld, step * q)
    // La lámina de la hoja, corta y ancha, plegada sobre el eje: basta para leerse como un grano con pico.
    emitLeaf(c.leaves, c.h, {
      p: lp, dir: dir2, up: out2, length: step * (male ? 2.6 : 2.5) * lerp(0.88, 1.12, r), width: male ? 7 : 12.5, arch: 0.15, curl: 0, fold: 0.75, phase: r,
      yellow: male ? 0.6 : 0.12 + r * 0.22, brown: male ? 0.5 : 0, young: 0.85, light: 1.0, baseY: c.origin.y, sway: 0,
    })
  }
}
