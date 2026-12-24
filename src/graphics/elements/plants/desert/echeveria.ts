import { Vector3 } from 'three'
import { clamp01, lerp, smoothstep } from '@/core/math'
import { chance, emitLeaf } from '../../core/emit'
import { GOLDEN, leafTone, type LeafTone, type PlantBuilder, type PlantContext } from '../context'
import { rosetteStem, setThickness } from './space'

/** Hojas vivas de una roseta adulta; las que quedan por debajo se secan y desaparecen. */
const LEAVES = 58
const WITHERING = 7
const p = new Vector3()
const dir = new Vector3()
const up = new Vector3()
const center = new Vector3()
const tone: LeafTone = { yellow: 0, brown: 0, fallen: false }

interface Rosette {
  center: Vector3
  /** Radio y altura que puede ocupar. */
  radius: number
  height: number
  /** Madurez 0–1: cuántas hojas lleva hechas. */
  growth: number
  id: number
  /** Inclinación hacia fuera de los hijuelos. */
  lean: Vector3
}

/**
 * Las hojas nacen en el centro y las anteriores se abren y bajan: la posición depende del rango contado
 * desde el centro, que avanza de forma continua, y el aspecto, del número de hoja, que no cambia.
 */
function rosette(c: PlantContext, r: Rosette): void {
  const { seed } = c.el
  const { wilt, collapse } = c.vigor
  const live = lerp(16, LEAVES, r.growth)
  const made = 400 + 75 * r.growth
  const newest = Math.floor(made)
  rosetteStem(c, r.center, r.radius * 0.13, r.height * 0.24 * (1 - collapse * 0.5))
  for (let k = 0; k < live + WITHERING; k++) {
    const i = newest - k
    const rank = made - i
    const t = rank / live
    // Vejez: por debajo de la última hoja viva encoge y se seca.
    const spent = clamp01((rank - live) / WITHERING)
    const id = r.id * 1000 + i
    const age = clamp01(t)
    leafTone(c, id, age, tone)
    if (tone.fallen && age > 0.55) continue
    const r1 = chance(seed, id, 1), r2 = chance(seed, id, 2), r3 = chance(seed, id, 3)
    const yaw = i * GOLDEN + (r1 - 0.5) * 0.12 + seed
    const open = Math.pow(age, 0.85)
    // Con sed la roseta se cierra sobre el centro; muerta, se desploma.
    const elevation = lerp(1.5, 0.13, smoothstep(-0.12, 1, open)) + (r2 - 0.5) * 0.08 + wilt * 0.3 * open * (1 - c.v.dead) - collapse * 0.3 * (1 - open) - spent * 0.3
    const length = r.radius * lerp(0.3, 0.93, Math.pow(smoothstep(-0.1, 0.92, age), 0.8)) * lerp(0.95, 1.04, r3) * (1 - spent * 0.45) * (1 - wilt * 0.1)
    const cy = Math.cos(yaw), sy = Math.sin(yaw)
    const ring = r.radius * 0.1 * Math.sqrt(age)
    p.set(cy * ring, r.height * lerp(0.36, 0.1, Math.pow(age, 0.7)) * (1 - collapse * 0.5), sy * ring)
    p.addScaledVector(r.lean, p.y)
    c.toWorld(p).add(r.center)
    dir.set(cy * Math.cos(elevation), Math.sin(elevation), sy * Math.cos(elevation)).addScaledVector(r.lean, 0.5)
    c.toWorld(dir).normalize()
    // En el centro la hoja está vertical y su haz mira al eje; UP dejaría de servir.
    up.set(-cy * Math.sin(elevation), Math.cos(elevation), -sy * Math.sin(elevation))
    up.x += (r2 - 0.5) * 0.12
    up.z += (r3 - 0.5) * 0.12
    c.toWorld(up)
    const before = c.leaves.count
    emitLeaf(c.leaves, c.h, {
      p, dir, up, length,
      width: lerp(1.5, 1, smoothstep(0, 0.45, age)) * lerp(0.95, 1.06, r1) * (1 - wilt * 0.16 - tone.brown * 0.26),
      arch: -0.42 * (1 - age * 0.55) - wilt * 0.25 + collapse * 0.7 + spent * 0.4, curl: tone.brown * lerp(-0.6, 0.8, r2),
      fold: 0, phase: r2,
      yellow: tone.yellow * 0.9, brown: Math.max(tone.brown, smoothstep(0.1, 0.9, spent), wilt * smoothstep(0.8, 1, age) * 0.9),
      young: 1 - smoothstep(0, 0.4, age), light: lerp(0.8, 1, r3) * (1 - spent * 0.4), baseY: c.origin.y, sway: 0,
    })
    if (c.leaves.count > before) setThickness(c.leaves, (1 - wilt * 0.42 - tone.brown * 0.25) * lerp(1.15, 1, age))
  }
}

const lean = new Vector3()

export const buildEcheveria: PlantBuilder = (c) => {
  const { seed } = c.el
  const { size } = c.v
  // Los hijuelos asoman bajo la corona del adulto, con sitio contado para no salir de la envolvente.
  const pups = chance(seed, 0, 71) > 0.35 ? 2 : 1
  const crowded = smoothstep(0.55, 1, size)
  const main = c.radius * lerp(1, 0.86, crowded)
  const turn = chance(seed, 1, 71) * Math.PI * 2
  const shift = (c.radius - main) * 0.9
  center.set(-Math.cos(turn) * shift, 0, -Math.sin(turn) * shift)
  c.toWorld(center).add(c.origin)
  rosette(c, { center, radius: main, height: c.height, growth: size, id: 0, lean: lean.set(0, 0, 0) })
  for (let k = 0; k < pups; k++) {
    const birth = 0.58 + k * 0.14
    const g = smoothstep(birth, 1.08, size)
    if (g < 0.02) continue
    const yaw = turn + (k === 0 ? 0 : 2.1 + chance(seed, k, 72) * 0.8)
    const radius = c.radius * 0.34 * Math.sqrt(g)
    center.set(Math.cos(yaw), 0, Math.sin(yaw)).multiplyScalar(c.radius - radius * 0.98)
    c.toWorld(center).add(c.origin)
    center.y = c.h.ground(center.x, center.z)
    rosette(c, { center, radius, height: c.height * 0.5 * Math.sqrt(g), growth: g * 0.3, id: k + 1, lean: lean.set(Math.cos(yaw) * 0.35, 0, Math.sin(yaw) * 0.35) })
  }
}
