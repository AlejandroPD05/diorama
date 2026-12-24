import { Vector3 } from 'three'
import { clamp01, lerp, smoothstep } from '@/core/math'
import { chance, emitLeaf } from '../../core/emit'
import { envelopeLength, GOLDEN, leafTone, type LeafTone, type PlantBuilder, type PlantContext } from '../context'
import { rosetteStem, setThickness } from './space'

const LEAVES = 36
const WITHERING = 4
const PUPS = 4
const p = new Vector3()
const dir = new Vector3()
const up = new Vector3()
const center = new Vector3()
const lean = new Vector3()
const tone: LeafTone = { yellow: 0, brown: 0, fallen: false }

/** Roseta de hojas rígidas en espiral, erguidas en el centro y algo incurvadas; nace una hoja nueva y las demás se abren. */
function rosette(c: PlantContext, id0: number, growth: number, radius: number, height: number): void {
  const { seed } = c.el
  const { wilt, collapse } = c.vigor
  const live = lerp(10, LEAVES, growth)
  const made = 400 + 38 * growth
  const newest = Math.floor(made)
  rosetteStem(c, center, radius * 0.13, height * 0.07)
  for (let k = 0; k < live + WITHERING; k++) {
    const i = newest - k
    const rank = made - i
    const spent = clamp01((rank - live) / WITHERING)
    const age = clamp01(rank / live)
    const id = id0 * 1000 + i
    leafTone(c, id, age, tone)
    if (tone.fallen && age > 0.6) continue
    const r1 = chance(seed, id, 1), r2 = chance(seed, id, 2), r3 = chance(seed, id, 3)
    const yaw = i * GOLDEN + (r1 - 0.5) * 0.35 + seed + id0
    const open = smoothstep(-0.1, 1.05, age)
    // La sed cierra la roseta; muerta, las hojas pierden rigidez y se tumban.
    const elevation = lerp(1.45, 0.42, open) + (r2 - 0.5) * 0.24 + wilt * 0.28 * open * (1 - c.v.dead) - collapse * 0.45 - spent * 0.25
    const arch = -0.5 * lerp(0.5, 1, r3) - wilt * 0.35 * (1 - c.v.dead) + collapse * lerp(0.6, 2.4, r2)
    const born = smoothstep(0, 9, rank)
    const length = envelopeLength(elevation, arch, radius * 0.95, height * 0.97) * lerp(0.34, 1, born) * lerp(0.82, 1, r1) * (1 - spent * 0.5) * (1 - wilt * 0.06)
    const cy = Math.cos(yaw), sy = Math.sin(yaw)
    const ring = radius * 0.09 * Math.sqrt(age)
    p.set(cy * ring, height * (0.06 * (1 - age) - 0.02), sy * ring)
    c.toWorld(p).add(center)
    dir.set(cy * Math.cos(elevation), Math.sin(elevation), sy * Math.cos(elevation)).addScaledVector(lean, 0.55)
    c.toWorld(dir).normalize()
    up.set(-cy * Math.sin(elevation) + (r2 - 0.5) * 0.25, Math.cos(elevation), -sy * Math.sin(elevation) + (r3 - 0.5) * 0.25)
    c.toWorld(up)
    const before = c.leaves.count
    emitLeaf(c.leaves, c.h, {
      p, dir, up, length, width: (radius * 1.12) / Math.max(0.01, length) * lerp(0.45, 1, born) * lerp(0.92, 1.08, r2) * (1 - wilt * 0.18 - tone.brown * 0.14), arch,
      curl: tone.brown * lerp(-0.4, 0.5, r1), fold: 0, phase: r2,
      yellow: tone.yellow * 0.85, brown: Math.max(tone.brown, spent * 0.95, wilt * 0.16 + wilt * smoothstep(0.75, 1, age) * 0.5),
      young: 1 - smoothstep(0, 0.35, age), light: lerp(1, 0.78, age) + 0.12 * r3 - spent * 0.25, baseY: c.origin.y, sway: 0,
    })
    if (c.leaves.count > before) setThickness(c.leaves, (radius * 1.12 / Math.max(0.01, length)) * lerp(0.45, 1, born) * (1 - wilt * 0.35 - tone.brown * 0.2))
  }
}

export const buildHaworthia: PlantBuilder = (c) => {
  const { seed } = c.el
  const { size } = c.v
  const turn = chance(seed, 0, 81) * Math.PI * 2
  const crowded = smoothstep(0.45, 1, size)
  center.copy(c.origin)
  lean.set(0, 0, 0)
  rosette(c, 0, size, c.radius * lerp(1, 0.86, crowded), c.height)
  for (let k = 0; k < PUPS; k++) {
    const birth = 0.42 + k * 0.13 + chance(seed, k, 82) * 0.05
    const g = smoothstep(birth, birth + 0.55, size)
    if (g < 0.015) continue
    const yaw = turn + k * GOLDEN + (chance(seed, k, 83) - 0.5) * 0.5
    const radius = c.radius * lerp(0.46, 0.58, chance(seed, k, 84)) * Math.sqrt(g)
    center.set(Math.cos(yaw), 0, Math.sin(yaw)).multiplyScalar(Math.min(c.radius * 0.62, c.radius - radius * 0.9))
    c.toWorld(center).add(c.origin)
    center.y = c.h.ground(center.x, center.z)
    lean.set(Math.cos(yaw) * 0.4, 0, Math.sin(yaw) * 0.4)
    rosette(c, k + 1, g * 0.24, radius, c.height * lerp(0.5, 0.64, chance(seed, k, 85)) * Math.sqrt(g))
  }
}
