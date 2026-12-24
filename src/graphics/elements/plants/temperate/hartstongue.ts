import { Vector3 } from 'three'
import { clamp01, lerp, smoothstep } from '@/core/math'
import { chance, emitLeaf } from '../../core/emit'
import { envelopeLength, GOLDEN, leafTone, UP, type LeafTone, type PlantBuilder } from '../context'

const FRONDS = 34
const p = new Vector3()
const dir = new Vector3()
const up = new Vector3()
const tone: LeafTone = { yellow: 0, brown: 0, fallen: false }

/** Lengua de ciervo: embudo de cintas enteras. Las nuevas salen enrolladas en báculo del centro y maduran hacia fuera. */
export const buildHartstongue: PlantBuilder = (c) => {
  const { seed, scale } = c.el
  const { wilt, collapse } = c.vigor
  for (let i = 0; i < FRONDS; i++) {
    const birth = 1.02 * Math.pow(i / FRONDS, 0.92) - 0.14
    const grown = (c.v.size - birth) / 0.26
    if (grown <= 0.05) break
    const g = smoothstep(0, 1, grown)
    const age = clamp01((c.v.size - birth) / 0.85)
    leafTone(c, i, age, tone)
    if (tone.fallen) continue
    const r = chance(seed, i, 1), r2 = chance(seed, i, 2), r3 = chance(seed, i, 3), r4 = chance(seed, i, 4)
    const yaw = i * GOLDEN + (r - 0.5) * 0.6
    const openness = clamp01(lerp(Math.pow(age, 0.9), r4 * 1.05 - 0.05, 0.74))
    const elevation = lerp(1.45, 0.92, openness) + (r2 - 0.5) * 0.2 - wilt * 0.3 - collapse * 0.45
    const arch = lerp(0.3, 1.7, openness) + r3 * 0.35 + wilt * 1.0
    const full = envelopeLength(elevation, arch, c.radius * 0.95, c.height * 0.98)
    const length = Math.min(full, c.height * 1.12) * lerp(0.82, 1.04, r2) * lerp(0.36, 1, g) * (1 - collapse * 0.22)
    const cy = Math.cos(yaw), sy = Math.sin(yaw)
    const offset = 0.022 * scale * (0.35 + age)
    p.set(cy * offset, -0.012, sy * offset)
    c.toWorld(p).add(c.origin)
    dir.set(cy * Math.cos(elevation), Math.sin(elevation), sy * Math.cos(elevation))
    c.toWorld(dir)
    up.copy(UP).addScaledVector(dir, -dir.y)
    up.x += (r2 - 0.5) * 0.45
    up.z += (r3 - 0.5) * 0.45
    const unfurl = smoothstep(0.1, 0.78, g)
    emitLeaf(c.leaves, c.h, {
      p, dir, up, length,
      width: lerp(0.42, 1.12, unfurl) * lerp(0.9, 1.12, r) * (1 - wilt * 0.12 - tone.brown * 0.3),
      arch: arch * lerp(0.15, 1, unfurl), curl: lerp(-8.5, (r3 - 0.5) * 0.7, unfurl) + wilt * 0.5 + tone.brown * 0.6,
      // Sin turgencia los bordes se recogen hacia abajo y la cinta parece un canalón invertido.
      fold: lerp(-0.4, 0.02, unfurl) + (r2 - 0.5) * 0.16 + wilt * 0.62 + tone.brown * 0.45, phase: r3,
      yellow: tone.yellow, brown: tone.brown, young: clamp01((1 - g) * 0.95 + (1 - age) * 0.35 - 0.05),
      light: lerp(1, 0.7, openness) + r * 0.12, baseY: c.origin.y, sway: 0.8,
    })
  }
}
