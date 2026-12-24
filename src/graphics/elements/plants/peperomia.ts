import { Vector3 } from 'three'
import { clamp01, lerp, smoothstep } from '@/core/math'
import { chance, emitLeaf, emitStem } from '../core/emit'
import { envelopeLength, GOLDEN, internodes, leafTone, UP, type LeafTone, type PlantBuilder } from './context'

const STEMS = 9
const NODES = 6
const p = new Vector3()
const dir = new Vector3()
const out = new Vector3()
const lp = new Vector3()
const ld = new Vector3()
const lu = new Vector3()
const su = new Vector3()
const share: number[] = []
const tone: LeafTone = { yellow: 0, brown: 0, fallen: false }

/** Mata carnosa: tallos gruesos y cortos con hojas alternas obovadas, cóncavas y muy brillantes. */
export const buildPeperomia: PlantBuilder = (c) => {
  const { seed, scale } = c.el
  const { wilt, collapse } = c.vigor
  const size = c.v.size
  const blade = Math.min(0.24 * scale * lerp(0.5, 1, Math.sqrt(size)), c.radius * 0.66 + 0.02)
  for (let k = 0; k < STEMS; k++) {
    const stemBirth = (k / STEMS) * 0.7 - 0.08
    if (size <= stemBirth) break
    const radial = k === 0 ? 0.05 : clamp01(Math.sqrt(k / STEMS) * 0.8 + chance(seed, k, 5) * 0.25)
    const yaw = k * GOLDEN + chance(seed, k, 6) * 0.7
    const elevation = lerp(1.5, 0.72, radial) - wilt * 0.22 - collapse * 0.45
    const arch = -0.3 + wilt * 0.8 + collapse * 0.6
    const growth = smoothstep(stemBirth, stemBirth + 0.45, size)
    const reach = envelopeLength(elevation, arch, Math.max(0.03, c.radius - blade * 0.9), Math.max(0.04, c.height - blade * 0.35))
    const length = reach * lerp(0.55, 1, growth) * lerp(0.76, 1, chance(seed, k, 7)) * (1 - collapse * 0.35)
    out.set(Math.cos(yaw), 0, Math.sin(yaw))
    c.toWorld(out)
    p.copy(out).multiplyScalar(0.03 * scale).add(c.origin)
    p.y -= 0.02
    dir.copy(out).multiplyScalar(Math.cos(elevation)).addScaledVector(UP, Math.sin(elevation))
    internodes(size, stemBirth, 0.065, NODES, share)
    for (let j = 0; j < NODES; j++) {
      const birth = stemBirth + j * 0.065
      if (size <= birth) break
      const t = j / (NODES - 1)
      const r0 = 0.0175 * scale * lerp(1, 0.62, t) * lerp(0.65, 1, Math.sqrt(size))
      emitStem(c.stems, {
        p, dir, up: su.copy(UP), length: length * share[j]!, arch: arch / NODES, r0, r1: r0 * (j === NODES - 1 ? 0.35 : 0.93), phase: chance(seed, k, 8),
        yellow: c.vigor.yellow * 0.7, brown: c.vigor.brown, woody: 0.3 - 0.2 * t, light: 0.35 + 0.4 * t, baseY: c.origin.y, sway: 0.35,
      })
      const leavesHere = j === NODES - 1 ? 2 : 1
      for (let m = 0; m < leavesHere; m++) {
        const id = k * 16 + j * 2 + m
        const g = smoothstep(birth, birth + 0.26, size)
        const age = clamp01((size - birth) / 0.75)
        leafTone(c, id, age, tone)
        if (tone.fallen) continue
        const r = chance(seed, id, 9), r2 = chance(seed, id, 10)
        const turn = yaw + (j + m * 1.3) * 2.3 + r * 0.6
        ld.set(Math.cos(turn), 0, Math.sin(turn))
        // El centro de la mata está ocupado: las hojas se orientan hacia fuera.
        ld.addScaledVector(out, 0.75 * radial)
        ld.normalize()
        lu.copy(UP).addScaledVector(ld, -0.25)
        lu.x += (r - 0.5) * 0.85
        lu.z += (r2 - 0.5) * 0.85
        ld.y = lerp(-0.05, 0.95, t * 0.6 + r * 0.4) - wilt * 1.0
        ld.normalize()
        const len = blade * lerp(0.38, 1, g) * lerp(0.82, 1.06, r2) * (j === NODES - 1 ? 0.78 : 1)
        lp.copy(p)
        emitStem(c.stems, {
          p: lp, dir: ld, up: su.copy(UP), length: len * 0.24, arch: 0.25, r0: r0 * 0.55, r1: r0 * 0.2, phase: r,
          yellow: tone.yellow, brown: tone.brown, woody: 0.05, light: 0.7, baseY: c.origin.y, sway: 0.35,
        })
        emitLeaf(c.leaves, c.h, {
          p: lp, dir: ld, up: lu, length: len, width: lerp(0.9, 1.08, r) * (1 - wilt * 0.12 - tone.brown * 0.3), arch: 0.4 + r * 0.45 + wilt * 0.95,
          curl: tone.brown * 1.1 - 0.12, fold: -0.05 + wilt * 0.45 + tone.brown * 0.55, phase: r2, yellow: tone.yellow, brown: tone.brown,
          young: clamp01((1 - g) * 0.9 + (j >= NODES - 2 ? 0.35 : 0) + r * 0.18), light: lerp(0.45, 1, t) + 0.1 * r, baseY: c.origin.y, sway: 0.35,
        })
      }
    }
  }
}
