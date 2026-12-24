import { Vector3 } from 'three'
import { clamp01, lerp, smoothstep } from '@/core/math'
import { isInside } from '@/domain/containers'
import { chance, emitLeaf, emitStem } from '../core/emit'
import { leafTone, UP, type LeafTone, type PlantBuilder } from './context'

const MAX_NODES = 820
const p = new Vector3()
const next = new Vector3()
const dir = new Vector3()
const ld = new Vector3()
const lp = new Vector3()
const lu = new Vector3()
const normal = new Vector3()
const tone: LeafTone = { yellow: 0, brown: 0, fallen: false }

interface Runner {
  x: number
  z: number
  y: number
  heading: number
  /** Distancia recorrida desde la corona. */
  travelled: number
  id: number
  depth: number
}

/** Rastrera: guías ramificadas que siguen la superficie, con hojas alternas muy juntas. */
export const buildCreeper: PlantBuilder = (c) => {
  const { seed, scale } = c.el
  const { wilt, collapse, brown, yellow } = c.vigor
  const step = 0.052 * Math.sqrt(scale)
  const reach = c.radius
  const blade = 0.082 * Math.sqrt(scale) * lerp(0.75, 1, c.v.size)
  const mains = 9 + Math.floor(chance(seed, 0, 20) * 3)
  const queue: Runner[] = []
  for (let k = 0; k < mains; k++) {
    queue.push({
      x: c.origin.x, z: c.origin.z, y: c.origin.y + 0.006, heading: (k / mains) * Math.PI * 2 + chance(seed, k, 21) * 0.8 + c.el.rotation[1],
      travelled: 0, id: (k + 1) * 1000, depth: 0,
    })
  }
  let nodes = 0
  while (queue.length && nodes < MAX_NODES) {
    const run = queue.shift()!
    for (let i = 0; nodes < MAX_NODES; i++) {
      const id = run.id + i
      const left = reach * lerp(0.72, 1.12, chance(seed, run.id, 22)) - run.travelled
      if (left <= 0) break
      run.heading += (chance(seed, id, 23) - 0.5) * 0.85
      const x = run.x + Math.cos(run.heading) * step
      const z = run.z + Math.sin(run.heading) * step
      const y = c.h.surface(x, z) + 0.008 + chance(seed, id, 24) * 0.012
      if (!isInside(c.h.kind, x, y, z, 0.05) || Math.hypot(x - c.origin.x, z - c.origin.z) > reach || c.h.wet(x, z)) {
        run.heading += 1.9
        run.travelled += step
        continue
      }
      // Un escalón demasiado alto no se salta: la guía rodea el obstáculo.
      if (Math.abs(y - run.y) > 0.26) {
        run.heading += chance(seed, id, 25) > 0.5 ? 1.1 : -1.1
        run.travelled += step * 0.5
        continue
      }
      // En los escalones de piedra o tronco la guía trepa pegada a la pared, con nudos intermedios.
      const rungs = Math.max(1, Math.round(Math.abs(y - run.y) / (step * 0.95)))
      const age = clamp01((left / reach) * 1.3)
      const r0 = lerp(0.0032, 0.0085, age) * Math.sqrt(scale) * (run.depth ? 0.75 : 1)
      const g = smoothstep(0, step * 4.5, left)
      const from = { x: run.x, y: run.y, z: run.z }
      p.set(from.x, from.y, from.z)
      for (let k = 1; k <= rungs; k++) {
        nodes++
        const node = id + k * 100003
        const climbing = rungs > 1 && k < rungs
        const f = k / rungs
        next.set(lerp(from.x, x, f), lerp(from.y, y, f), lerp(from.z, z, f))
        dir.copy(next).sub(p)
        const length = dir.length()
        if (length < 1e-4) continue
        dir.divideScalar(length)
        emitStem(c.stems, {
          p, dir, up: UP, length: length * 1.04, arch: 0, r0, r1: r0 * 0.95, phase: chance(seed, node, 26), yellow: yellow * 0.4, brown,
          woody: lerp(0.35, 0.95, age), light: 0.7, baseY: next.y, sway: 0,
        })
        p.copy(next)
        leafTone(c, node, age, tone)
        const count = chance(seed, node, 27) > 0.4 ? 2 : 1
        for (let m = 0; m < count && !tone.fallen; m++) {
          const r = chance(seed, node, 28 + m * 3), r2 = chance(seed, node, 29 + m * 3)
          const sign = (i + k + m) % 2 === 0 ? 1 : -1
          const a = run.heading + sign * lerp(0.6, 1.35, r)
          const e = 0.03
          if (climbing) {
            const out = y > from.y ? -1 : 1
            normal.set(Math.cos(run.heading) * out, 0.45, Math.sin(run.heading) * out).normalize()
          } else {
            normal.set(c.h.surface(next.x - e, next.z) - c.h.surface(next.x + e, next.z), 2 * e, c.h.surface(next.x, next.z - e) - c.h.surface(next.x, next.z + e)).normalize()
            if (normal.y < 0.35) normal.set(normal.x, 0.35, normal.z).normalize()
          }
          ld.set(Math.cos(a), climbing ? 0.2 : 0, Math.sin(a))
          ld.addScaledVector(normal, -ld.dot(normal) + lerp(0.15, 0.75, r2) - wilt * 0.4).normalize()
          lu.copy(normal)
          lu.x += (r - 0.5) * 0.8
          lu.z += (r2 - 0.5) * 0.8
          lp.copy(next).addScaledVector(normal, 0.006 + r2 * 0.02)
          emitLeaf(c.leaves, c.h, {
            p: lp, dir: ld, up: lu, length: blade * lerp(0.3, 1, g) * lerp(0.62, 1.12, r2) * (1 - collapse * 0.25), width: lerp(0.9, 1.12, r) * (1 - tone.brown * 0.25),
            arch: 0.35 + r * 0.5 + wilt * 0.7, curl: tone.brown, fold: 0.02 + wilt * 0.7 + tone.brown * 0.5, phase: r,
            yellow: tone.yellow, brown: tone.brown, young: clamp01((1 - g) * 1.1 + r2 * 0.25), light: 0.72 + r2 * 0.34, baseY: next.y, sway: 0.4,
          })
        }
      }
      if (run.depth < 2 && i > 1 && chance(seed, id, 34) < 0.27) {
        queue.push({ x, y, z, heading: run.heading + (chance(seed, id, 35) > 0.5 ? 0.9 : -0.9), travelled: run.travelled + step, id: (run.id * 31 + i * 977) % 1000003, depth: run.depth + 1 })
      }
      run.x = x
      run.y = y
      run.z = z
      run.travelled += step
    }
  }
}
