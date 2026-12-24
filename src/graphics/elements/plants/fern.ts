import { Vector3 } from 'three'
import { clamp01, lerp, smoothstep } from '@/core/math'
import { chance, emitLeaf } from '../core/emit'
import { envelopeLength, GOLDEN, leafTone, UP, type LeafTone, type PlantBuilder } from './context'

const FRONDS = 44
const p = new Vector3()
const dir = new Vector3()
const up = new Vector3()
const tone: LeafTone = { yellow: 0, brown: 0, fallen: false }

/** Roseta: las frondes nacen enrolladas y erguidas en el centro y se abren y arquean al envejecer. */
export const buildFern: PlantBuilder = (c) => {
  const { seed } = c.el
  const { wilt, collapse } = c.vigor
  for (let i = 0; i < FRONDS; i++) {
    const birth = 0.98 * (i / FRONDS) - 0.12
    const grown = (c.v.size - birth) / 0.24
    if (grown <= 0.04) break
    const g = smoothstep(0, 1, grown)
    const age = clamp01((c.v.size - birth) / 0.75)
    leafTone(c, i, age, tone)
    if (tone.fallen) continue
    const r1 = chance(seed, i, 1), r2 = chance(seed, i, 2), r3 = chance(seed, i, 3)
    const yaw = i * GOLDEN + (r1 - 0.5) * 0.7
    // Apertura: manda la edad, pero cada fronde tiene su porte; así la corona se llena por capas.
    const openness = clamp01(lerp(Math.pow(age, 0.8), chance(seed, i, 5), 0.72))
    const elevation = lerp(1.46, 0.7, openness) + (r2 - 0.5) * 0.22 - wilt * 0.35 - collapse * 0.35
    const arch = lerp(0.18, 1.5, openness) + r3 * 0.4 + wilt * 0.95
    const full = envelopeLength(elevation, arch, c.radius * 0.96, c.height)
    const length = Math.min(full, c.height * 1.25) * lerp(0.78, 1, chance(seed, i, 4)) * lerp(0.4, 1, g) * (1 - collapse * 0.25)
    const cy = Math.cos(yaw), sy = Math.sin(yaw)
    const offset = 0.018 * c.el.scale * (0.4 + age)
    p.set(cy * offset, -0.015, sy * offset)
    c.toWorld(p).add(c.origin)
    dir.set(cy * Math.cos(elevation), Math.sin(elevation), sy * Math.cos(elevation))
    c.toWorld(dir)
    up.copy(UP).addScaledVector(dir, -dir.y)
    up.x += (r2 - 0.5) * 0.5
    up.z += (r3 - 0.5) * 0.5
    const unfurl = smoothstep(0.12, 0.72, g)
    emitLeaf(c.leaves, c.h, {
      p, dir, up, length,
      width: lerp(0.35, 1.14, unfurl) * (1 - tone.brown * 0.35) * lerp(0.92, 1.1, r1),
      arch: arch * lerp(0.2, 1, unfurl), curl: lerp(-7.5, 0, unfurl) + wilt * 0.35,
      fold: 0.1 + wilt * 0.75 + tone.brown * 0.5, phase: r1,
      yellow: tone.yellow, brown: tone.brown, young: clamp01((1 - g) * 0.9 + (1 - age) * 0.45 + r3 * 0.2),
      light: lerp(1, 0.55, openness) + r2 * 0.15, baseY: c.origin.y, sway: 1,
    })
  }
}
