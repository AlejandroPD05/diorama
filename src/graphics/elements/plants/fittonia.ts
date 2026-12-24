import { Vector3 } from 'three'
import { clamp01, lerp, smoothstep } from '@/core/math'
import { chance, emitLeaf, emitStem } from '../core/emit'
import { envelopeLength, GOLDEN, internodes, leafTone, UP, type LeafTone, type PlantBuilder } from './context'

const STEMS = 13
const NODES = 4
const p = new Vector3()
const dir = new Vector3()
const out = new Vector3()
const side = new Vector3()
const lp = new Vector3()
const ld = new Vector3()
const lu = new Vector3()
const su = new Vector3()
const share: number[] = []
const tone: LeafTone = { yellow: 0, brown: 0, fallen: false }

/** Mata baja: tallos rastreros que se incorporan, con pares de hojas opuestas y decusadas. */
export const buildFittonia: PlantBuilder = (c) => {
  const { seed, scale } = c.el
  const { wilt, collapse } = c.vigor
  const size = c.v.size
  const blade = Math.min(0.185 * scale * lerp(0.55, 1, Math.sqrt(size)), c.radius * 0.6 + 0.025)
  for (let k = 0; k < STEMS; k++) {
    const stemBirth = (k / STEMS) * 0.66 - 0.08
    if (size <= stemBirth) break
    const f = Math.sqrt((k + 0.6) / STEMS)
    // El orden de aparición alterna centro y borde para que la mata sea compacta desde pequeña.
    const radial = clamp01(f * 0.75 + chance(seed, k, 5) * 0.35)
    const yaw = k * GOLDEN + chance(seed, k, 6) * 0.6
    const elevation = lerp(1.35, 0.42, radial) - wilt * 0.3 - collapse * 0.3
    const arch = -0.35 + wilt * 1.5
    const growth = smoothstep(stemBirth, stemBirth + 0.4, size)
    const reach = envelopeLength(elevation, arch, Math.max(0.03, c.radius - blade * 0.95), Math.max(0.03, c.height - blade * 0.22))
    const length = reach * lerp(0.55, 1, growth) * lerp(0.8, 1, chance(seed, k, 7)) * (1 - collapse * 0.3)
    out.set(Math.cos(yaw), 0, Math.sin(yaw))
    c.toWorld(out)
    p.copy(out).multiplyScalar(0.02 * scale).add(c.origin)
    p.y -= 0.01
    dir.copy(out).multiplyScalar(Math.cos(elevation)).addScaledVector(UP, Math.sin(elevation))
    internodes(size, stemBirth, 0.09, NODES, share)
    for (let j = 0; j < NODES; j++) {
      const birth = stemBirth + j * 0.09
      if (size <= birth) break
      const t = (j + 1) / NODES
      const r0 = 0.0085 * scale * lerp(1, 0.6, j / NODES)
      emitStem(c.stems, {
        p, dir, up: su.copy(UP), length: length * share[j]!, arch: arch / NODES, r0, r1: r0 * (j === NODES - 1 ? 0.4 : 0.88), phase: chance(seed, k, 8),
        yellow: c.vigor.yellow * 0.6, brown: c.vigor.brown, woody: 0.12 + 0.2 * (1 - t), light: 0.35 + 0.3 * t, baseY: c.origin.y, sway: 0.5,
      })
      const g = smoothstep(birth, birth + 0.24, size)
      const terminal = j === NODES - 1
      side.crossVectors(UP, dir)
      if (side.lengthSq() < 1e-4) side.set(-out.z, 0, out.x)
      side.normalize()
      for (let m = 0; m < 2; m++) {
        const id = k * 16 + j * 2 + m
        const age = clamp01((size - birth) / 0.7)
        leafTone(c, id, age, tone)
        if (tone.fallen) continue
        const sign = m === 0 ? 1 : -1
        const r = chance(seed, id, 9), r2 = chance(seed, id, 10)
        if (j % 2 === 0) ld.copy(side).multiplyScalar(sign).addScaledVector(out, 0.42)
        else ld.copy(out).multiplyScalar(sign > 0 ? 1 : -0.75).addScaledVector(side, (r - 0.5) * 0.7)
        ld.y = lerp(0.12, 0.5, terminal ? 1 : r * 0.7) - wilt * 1.25
        ld.normalize()
        const len = blade * lerp(0.4, 1, g) * lerp(0.8, 1.08, r2) * (terminal ? 0.72 : 1) * (1 - tone.brown * 0.3)
        lp.copy(p).addScaledVector(ld, r0)
        lu.copy(UP).addScaledVector(out, 0.35)
        lu.x += (r - 0.5) * 0.45
        lu.z += (r2 - 0.5) * 0.45
        const petiole = len * 0.2
        emitStem(c.stems, {
          p: lp, dir: ld, up: su.copy(UP), length: petiole, arch: 0.2, r0: r0 * 0.6, r1: r0 * 0.28, phase: r,
          yellow: tone.yellow, brown: tone.brown, woody: 0.05, light: 0.6, baseY: c.origin.y, sway: 0.5,
        })
        emitLeaf(c.leaves, c.h, {
          p: lp, dir: ld, up: lu, length: len, width: lerp(0.92, 1.12, r) * (1 - wilt * 0.22), arch: 0.45 + r * 0.4 + wilt * 1.15,
          curl: tone.brown * 1.2, fold: -0.06 + wilt * 0.6 + tone.brown * 0.5, phase: r2, yellow: tone.yellow, brown: tone.brown,
          young: clamp01((1 - g) * 0.8 + (terminal ? 0.45 : 0) + r * 0.2), light: lerp(0.42, 1, t) + 0.1 * r, baseY: c.origin.y, sway: 0.5,
        })
      }
    }
  }
}
