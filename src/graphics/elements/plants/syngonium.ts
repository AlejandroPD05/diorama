import { Vector3 } from 'three'
import { clamp01, lerp, smoothstep } from '@/core/math'
import { chance, emitLeaf, emitStem } from '../core/emit'
import { GOLDEN, internodes, leafTone, UP, type LeafTone, type PlantBuilder } from './context'

const STEMS = 7
const NODES = 9
const p = new Vector3()
const dir = new Vector3()
const out = new Vector3()
const lp = new Vector3()
const ld = new Vector3()
const lu = new Vector3()
const su = new Vector3()
const share: number[] = []
const tone: LeafTone = { yellow: 0, brown: 0, fallen: false }

/** Porte vertical: tallos erguidos con pecíolos largos que rematan en hojas sagitadas colgantes. */
export const buildSyngonium: PlantBuilder = (c) => {
  const { seed, scale } = c.el
  const { wilt, collapse } = c.vigor
  const size = c.v.size
  const blade = Math.min(0.34 * scale * lerp(0.42, 1, Math.sqrt(size)), c.radius * 0.72 + 0.03)
  for (let k = 0; k < STEMS; k++) {
    const stemBirth = (k / STEMS) * 0.64 - 0.08
    if (size <= stemBirth) break
    const yaw = k * GOLDEN + chance(seed, k, 6) * 0.8
    const lean = (k === 0 ? 0.06 : lerp(0.05, 0.17, chance(seed, k, 5))) + collapse * 0.5
    const growth = smoothstep(stemBirth, stemBirth + 0.5, size)
    const height = Math.max(0.03, c.height - blade * 0.5) * lerp(k === 0 ? 1 : 0.5, k === 0 ? 1 : 0.92, chance(seed, k, 7)) * lerp(0.6, 1, growth) * (1 - collapse * 0.4)
    out.set(Math.cos(yaw), 0, Math.sin(yaw))
    c.toWorld(out)
    p.copy(out).multiplyScalar(0.035 * scale).add(c.origin)
    p.y -= 0.02
    dir.copy(out).multiplyScalar(Math.sin(lean)).addScaledVector(c.toWorld(su.copy(UP)), Math.cos(lean)).normalize()
    internodes(size, stemBirth, 0.062, NODES, share)
    for (let j = 0; j < NODES; j++) {
      const birth = stemBirth + j * 0.062
      if (size <= birth) break
      const t = j / (NODES - 1)
      const r0 = 0.0135 * scale * lerp(1, 0.6, t) * lerp(0.6, 1, Math.sqrt(size))
      // El tallo se endereza al llegar a su radio, salvo que ya se haya tumbado.
      const rx = p.x - c.origin.x, rz = p.z - c.origin.z
      const stray = Math.hypot(rx, rz)
      const excess = clamp01((stray - c.radius * 0.22) / (c.radius * 0.3)) * (1 - collapse)
      if (excess > 0) dir.add(su.set(-rx / stray, 0, -rz / stray).multiplyScalar(excess * 0.45)).normalize()
      // Zigzag suave del tallo: cada entrenudo corrige la dirección del anterior.
      su.set(chance(seed, k * 32 + j, 11) - 0.5, 0, chance(seed, k * 32 + j, 12) - 0.5)
      emitStem(c.stems, {
        p, dir, up: su, length: height * share[j]!, arch: 0.16 + wilt * 0.12, r0, r1: r0 * (j === NODES - 1 ? 0.35 : 0.93), phase: chance(seed, k, 8),
        yellow: c.vigor.yellow * 0.6, brown: c.vigor.brown, woody: lerp(0.55, 0.05, t), light: 0.4 + 0.45 * t, baseY: c.origin.y, sway: 0.8,
      })
      dir.lerp(su.copy(UP), 0.12).normalize()
      const g = smoothstep(birth, birth + 0.26, size)
      const age = clamp01((size - birth) / 0.75)
      const id = k * 16 + j
      leafTone(c, id, age, tone)
      if (tone.fallen) continue
      const r = chance(seed, id, 9), r2 = chance(seed, id, 10), r3 = chance(seed, id, 13)
      const turn = yaw + j * 2.55 + r * 0.7
      ld.set(Math.cos(turn), 0, Math.sin(turn)).addScaledVector(out, 0.55).normalize()
      const outward = lu.copy(ld)
      const len = blade * lerp(0.3, 1, g) * lerp(0.74, 1.08, r2)
      const petioleReach = Math.max(0.03 * scale, c.radius - Math.hypot(p.x - c.origin.x, p.z - c.origin.z) - len * 0.72)
      const petiole = Math.min(0.36 * scale * lerp(0.4, 1, Math.sqrt(size)) * lerp(1, 0.6, t), petioleReach) * lerp(0.6, 1.02, r) * lerp(0.4, 1, g)
      ld.multiplyScalar(0.62 + 0.3 * (1 - t)).addScaledVector(UP, 0.85 - wilt * 0.6)
      ld.normalize()
      lp.copy(p)
      emitStem(c.stems, {
        p: lp, dir: ld, up: su.copy(UP), length: petiole, arch: 0.55 + r3 * 0.35 + wilt * 1.35 + collapse * 0.5, r0: r0 * 0.6, r1: r0 * 0.26, phase: r,
        yellow: tone.yellow, brown: tone.brown, woody: 0.02, light: 0.85, baseY: c.origin.y, sway: 0.8,
      })
      // El limbo gira hacia fuera y cae; el haz mira arriba y al exterior.
      const pitch = lerp(-0.12, -1.0, r3) - wilt * 0.95
      ld.copy(outward).applyAxisAngle(UP, (r2 - 0.5) * 1.3).multiplyScalar(Math.cos(pitch)).addScaledVector(UP, Math.sin(pitch))
      if (g < 0.35) ld.lerp(UP, 0.7)
      ld.normalize()
      lu.copy(outward).multiplyScalar(0.8).addScaledVector(UP, 0.75)
      lu.x += (r - 0.5) * 0.7
      lu.z += (r2 - 0.5) * 0.7
      const rolled = smoothstep(0.1, 0.5, g)
      emitLeaf(c.leaves, c.h, {
        p: lp, dir: ld, up: lu, length: len, width: lerp(0.3, lerp(0.9, 1.12, r), rolled) * (1 - wilt * 0.25 - tone.brown * 0.3),
        arch: 0.15 + r * 0.45 + wilt * 0.7, curl: tone.brown * 1.2, fold: lerp(-0.9, 0.02, rolled) + wilt * 0.6 + tone.brown * 0.5, phase: r2,
        yellow: tone.yellow, brown: tone.brown, young: clamp01((1 - g) * 0.9 + (1 - age) * 0.4 + r * 0.15),
        light: lerp(0.6, 1.02, t) + 0.1 * r, baseY: c.origin.y, sway: 0.9,
      })
    }
  }
}
