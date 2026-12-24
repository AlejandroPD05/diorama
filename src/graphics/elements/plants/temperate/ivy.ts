import { Vector3 } from 'three'
import { clamp01, lerp, smoothstep } from '@/core/math'
import { isInside } from '@/domain/containers'
import { chance, emitLeaf, emitStem } from '../../core/emit'
import { leafTone, UP, type LeafTone, type PlantBuilder } from '../context'
import { tintStem } from './finish'

const MAX_PIECES = 280
const MAX_LEAVES = 150
const p = new Vector3()
const next = new Vector3()
const dir = new Vector3()
const side = new Vector3()
const normal = new Vector3()
const lp = new Vector3()
const ld = new Vector3()
const lu = new Vector3()
const tone: LeafTone = { yellow: 0, brown: 0, fallen: false }

interface Shoot {
  x: number
  y: number
  z: number
  heading: number
  /** Curvatura propia: cada guía describe un arco largo en vez de temblar. */
  drift: number
  travelled: number
  id: number
  depth: number
}

/**
 * Hiedra: guías leñosas largas y poco ramificadas que siguen suelo, piedra y madera. En cada nudo, una hoja lobulada
 * sobre un pecíolo que la levanta hacia la luz; hacia la punta son menores y más claras.
 */
export const buildIvy: PlantBuilder = (c) => {
  const { seed } = c.el
  const { wilt, collapse, brown, yellow } = c.vigor
  const k0 = Math.sqrt(c.el.scale)
  const step = 0.058 * k0
  const blade = 0.158 * k0 * lerp(0.62, 1, c.v.size)
  // En la punta las hojas aún son pequeñas: basta este margen para no salirse de la mata.
  const reach = c.radius - blade * 0.7
  const mains = 6 + Math.floor(chance(seed, 0, 40) * 2)
  const queue: Shoot[] = []
  for (let k = 0; k < mains; k++) {
    queue.push({
      x: c.origin.x, z: c.origin.z, y: c.origin.y + 0.008, heading: ((k + chance(seed, k, 41) * 0.7) / mains) * Math.PI * 2 + c.el.rotation[1],
      drift: (chance(seed, k, 42) - 0.5) * 0.16, travelled: 0, id: (k + 1) * 1000, depth: 0,
    })
  }
  const budget = Math.max(1, c.el.scale)
  let pieces = 0
  let leaves = 0
  while (queue.length && pieces < MAX_PIECES * budget) {
    const run = queue.shift()!
    const goal = reach * lerp(0.86, 1.3, chance(seed, run.id, 43))
    for (let i = 0; pieces < MAX_PIECES * budget; i++) {
      const id = run.id + i
      const left = goal - run.travelled
      if (left <= 0) break
      run.heading += run.drift + (chance(seed, id, 44) - 0.5) * 0.36
      const stride = Math.min(step, left)
      const x = run.x + Math.cos(run.heading) * stride
      const z = run.z + Math.sin(run.heading) * stride
      // La guía se detiene en el borde de la mata: su trazado no cambia al crecer, solo se alarga.
      if (Math.hypot(x - c.origin.x, z - c.origin.z) > reach) break
      const y = c.h.surface(x, z) + 0.01 + chance(seed, id, 45) * 0.012 * smoothstep(0, step * 3, run.travelled)
      if (!isInside(c.h.kind, x, y, z, 0.07) || c.h.wet(x, z)) {
        run.heading += 1.9
        run.travelled += step
        continue
      }
      // Ante una pared que no puede trepar de un tirón, la guía la bordea.
      if (Math.abs(y - run.y) > 0.32) {
        run.heading += chance(seed, id, 46) > 0.5 ? 1.1 : -1.1
        run.travelled += step * 0.5
        continue
      }
      const rungs = Math.max(1, Math.round(Math.abs(y - run.y) / (step * 0.95)))
      const age = clamp01((left / reach) * 1.25)
      const r0 = lerp(0.0035, 0.0088, age) * k0 * lerp(0.6, 1, c.v.size) * (run.depth ? 0.78 : 1)
      const fromX = run.x, fromY = run.y, fromZ = run.z
      p.set(fromX, fromY, fromZ)
      for (let k = 1; k <= rungs; k++) {
        pieces++
        const node = id + k * 100003
        const f = k / rungs
        const climbing = rungs > 1 && k < rungs
        next.set(lerp(fromX, x, f), lerp(fromY, y, f), lerp(fromZ, z, f))
        dir.copy(next).sub(p)
        const length = dir.length()
        if (length < 1e-4) continue
        dir.divideScalar(length)
        emitStem(c.stems, {
          p, dir, up: UP, length: length * 1.05, arch: 0, r0, r1: r0 * 0.96, phase: chance(seed, run.id, 47), yellow: yellow * 0.3, brown: brown * 0.8,
          woody: lerp(0.45, 0.9, age), light: 0.75, baseY: next.y, sway: 0,
        })
        p.copy(next)
        // Una hoja cada dos tramos, alternando de lado: entrenudos largos.
        const slot = i + k - 1
        if (slot % 2 === 1 || leaves >= MAX_LEAVES * budget) continue
        leafTone(c, node, age, tone)
        if (tone.fallen) continue
        leaves++
        const g = smoothstep(-step * 0.5, step * 6, left)
        const r = chance(seed, node, 48), r2 = chance(seed, node, 49), r3 = chance(seed, node, 50)
        if (climbing) {
          const out = y > fromY ? -1 : 1
          normal.set(Math.cos(run.heading) * out, 0.4, Math.sin(run.heading) * out).normalize()
        } else {
          const e = 0.04
          normal.set(c.h.surface(x - e, z) - c.h.surface(x + e, z), 2 * e, c.h.surface(x, z - e) - c.h.surface(x, z + e)).normalize()
          if (normal.y < 0.4) normal.setY(0.4).normalize()
        }
        const sign = slot % 4 === 0 ? 1 : -1
        const turn = run.heading + sign * lerp(0.55, 1.45, r)
        side.set(Math.cos(turn), climbing ? 0.1 : 0, Math.sin(turn))
        side.addScaledVector(normal, -side.dot(normal)).normalize()
        const len = blade * lerp(0.26, 1, g) * lerp(0.68, 1.08, r2) * (1 - collapse * 0.2)
        ld.copy(side).multiplyScalar(0.75).addScaledVector(normal, lerp(0.55, 1.35, r3) - wilt * 0.35).normalize()
        lp.copy(next)
        emitStem(c.stems, {
          p: lp, dir: ld, up: normal, length: len * lerp(0.36, 0.7, r3) * lerp(0.6, 1, g), arch: 0.55 + r * 0.4 + wilt * 0.65, r0: 0.0042 * k0 * lerp(0.7, 1, g), r1: 0.003 * k0 * lerp(0.7, 1, g),
          phase: r, yellow: tone.yellow * 0.7, brown: tone.brown, woody: 0.4, light: 0.9, baseY: next.y, sway: 0.25,
        })
        // Los pecíolos de hiedra tiran a púrpura salvo en los brotes.
        if (tone.brown < 0.4) tintStem(c.stems, lerp(0.35, 1.06, g * age), 1.1)
        // El limbo se encara a la luz sea cual sea el rumbo del pecíolo; sin agua cuelga de él.
        ld.copy(side).addScaledVector(normal, lerp(-0.3, 0.22, r2) - wilt * 0.62)
        ld.addScaledVector(dir, 0.35).normalize()
        lu.copy(normal).addScaledVector(UP, 0.4)
        lu.x += (r - 0.5) * 0.55
        lu.z += (r2 - 0.5) * 0.55
        emitLeaf(c.leaves, c.h, {
          p: lp, dir: ld, up: lu, length: len, width: lerp(0.88, 1.08, r) * lerp(0.7, 1, smoothstep(0, 0.5, g)) * (1 - wilt * 0.1 - tone.brown * 0.22),
          arch: 0.12 + r3 * 0.4 + wilt * 0.55, curl: tone.brown * 0.9, fold: lerp(-0.35, 0.02, smoothstep(0, 0.6, g)) + (r - 0.5) * 0.16 + wilt * 0.35 + tone.brown * 0.45, phase: r2,
          yellow: tone.yellow, brown: tone.brown, young: clamp01((1 - g) * 1.15 - 0.05 + r3 * 0.12), light: lerp(0.78, 1, r3), baseY: next.y, sway: 0.35,
        })
      }
      if (run.depth < 2 && i > 1 && i % 2 === 0 && chance(seed, id, 51) < 0.4) {
        const turn = chance(seed, id, 52) > 0.5 ? 1 : -1
        queue.push({ x, y, z, heading: run.heading + turn * lerp(0.6, 1.1, chance(seed, id, 53)), drift: -turn * 0.05 + (chance(seed, id, 54) - 0.5) * 0.24, travelled: run.travelled + step, id: (run.id * 31 + i * 977) % 1000003, depth: run.depth + 1 })
      }
      run.x = x
      run.y = y
      run.z = z
      run.travelled += step
    }
  }
}
