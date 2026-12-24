import { Vector3 } from 'three'
import { clamp01, lerp, smoothstep } from '@/core/math'
import { bendAt, type BendPoint } from '../../core/bend'
import { chance, emitFree, pullInside } from '../../core/emit'
import { UP, type PlantBuilder, type PlantContext } from '../context'
import { SEGMENT_DOME, SEGMENT_RADIUS, TIP_RANGE } from './cereusShape'
import { headroom } from './space'

const BRANCHES = 3
const p = new Vector3()
const dir = new Vector3()
const up = new Vector3()
const turned = new Vector3()
const out = new Vector3()
const base = new Vector3()
const bend: BendPoint = { z: 0, y: 0, angle: 0 }

interface Column {
  /** Longitud del eje sin el casquete (dm). */
  length: number
  /** Radio de la cresta (dm). */
  radius: number
  /** Giro total del eje hacia `up` y tramo en que se reparte. */
  turn: number
  turnLength: number
  /** Arco repartido por todo el eje: porte vencido. */
  slump: number
  /** Cota de mundo hasta la que sube el corcho. */
  cork: number
}

/**
 * Columna de tramos iguales contados desde la punta. Lo que crece asoma por la base, bajo tierra o dentro del
 * tronco, y el ápice conserva siempre su forma: no hay tramo que aparezca a la vista.
 */
function column(c: PlantContext, k: Column): void {
  const { wilt, yellow, brown } = c.vigor
  const unit = k.radius / SEGMENT_RADIUS
  const count = Math.max(1, Math.ceil(k.length / unit))
  const girth = 1 - wilt * 0.27
  let along = 0
  for (let i = 0; i < count; i++) {
    const fromTip = count - 1 - i
    const length = i === 0 ? k.length - (count - 1) * unit : unit
    const turning = Math.max(0, Math.min(along + length, k.turnLength) - along) / Math.max(1e-4, k.turnLength)
    const arch = -k.turn * turning + (k.slump * length) / Math.max(0.05, k.length)
    const t = along / Math.max(1e-4, k.length)
    const taper = lerp(k.turn === 0 ? 0.88 : 0.8, 1, smoothstep(0, 0.35, t)) * lerp(0.95, 1, smoothstep(-0.5, 4, fromTip))
    const wide = unit * girth * taper
    emitFree(c.leaves, p, dir, up, wide, wide, length, [arch, 0, 0, k.cork], [
      clamp01(yellow * 0.85), clamp01(brown), Math.min(fromTip, TIP_RANGE) / TIP_RANGE, 1,
    ], c.origin.y, 0)
    bendAt(arch, 0, 1, bend)
    p.addScaledVector(dir, bend.z * length).addScaledVector(up, bend.y * length)
    // Transporte del marco: las costillas siguen alineadas al doblar.
    turned.copy(dir).multiplyScalar(Math.cos(bend.angle)).addScaledVector(up, -Math.sin(bend.angle))
    up.multiplyScalar(Math.cos(bend.angle)).addScaledVector(dir, Math.sin(bend.angle)).normalize()
    dir.copy(turned).normalize()
    along += length
  }
}

/** Candelabro: columna central y brazos que salen bajos, giran en codo y suben paralelos. */
export const buildCereus: PlantBuilder = (c) => {
  const { seed, scale } = c.el
  const { size } = c.v
  const { wilt, collapse } = c.vigor
  const radius = 0.105 * scale * lerp(0.42, 1, Math.pow(size, 0.75))
  const domeOf = (r: number) => (r / SEGMENT_RADIUS) * SEGMENT_DOME
  base.copy(c.origin)
  pullInside(c.h.kind, base, radius * 1.3)
  base.y = c.origin.y - 0.03 * scale
  const total = headroom(c, base, radius * 1.3, c.height * 0.97 + 0.03 * scale)
  const heading = chance(seed, 0, 32) * Math.PI * 2
  const cork = c.origin.y + c.height * lerp(0.03, 0.24, size)
  dir.set((chance(seed, 1, 32) - 0.5) * 0.06, 1, (chance(seed, 2, 32) - 0.5) * 0.06)
  c.toWorld(dir).normalize()
  up.set(Math.cos(heading), 0, Math.sin(heading)).addScaledVector(dir, -dir.x * Math.cos(heading) - dir.z * Math.sin(heading)).normalize()
  p.copy(base)
  const height = (total - domeOf(radius)) * (1 - wilt * 0.03) * (1 - collapse * 0.12)
  // Vence hacia donde haya sitio: nunca a través del cristal.
  const lean = Math.min(wilt * 0.1 + collapse * 0.7, (c.radius * 2) / Math.max(0.1, height))
  out.copy(p).addScaledVector(up, (-lean * height) / 2).setY(p.y + height)
  const slump = pullInside(c.h.kind, out, radius * 1.3) > 0.01 ? -lean : lean
  column(c, { length: height, radius, turn: 0, turnLength: 0, slump, cork })
  for (let k = 0; k < BRANCHES; k++) {
    const birth = 0.4 + k * 0.15 + chance(seed, k, 33) * 0.08
    const g = smoothstep(birth, birth + 0.6, size)
    if (g < 0.01 || (k === 2 && chance(seed, 5, 33) < 0.4)) continue
    const yaw = heading + 0.7 + (k * Math.PI * 2) / BRANCHES + (chance(seed, k, 34) - 0.5) * 0.6
    out.set(Math.cos(yaw), 0, Math.sin(yaw))
    c.toWorld(out)
    const r = radius * lerp(0.62, 0.86, g)
    const from = c.height * lerp(0.1, 0.3, chance(seed, k, 35)) + radius * 0.4
    const rise = lerp(0.12, 0.4, chance(seed, k, 36))
    const turn = Math.PI / 2 - rise - 0.04
    // El codo se mide para que el brazo quede separado del tronco y dentro de la envolvente.
    const wanted = Math.max(radius + r * 1.15, c.radius - r * 1.32)
    turned.copy(p.copy(base).setY(c.origin.y + from)).addScaledVector(out, wanted)
    const reach = wanted - pullInside(c.h.kind, turned, r * 1.3)
    if (reach < radius) continue
    const turnLength = (reach * turn) / Math.max(0.3, 1 - Math.sin(rise))
    const climb = headroom(c, turned.copy(p).addScaledVector(out, reach), r * 1.3, total * lerp(0.82, 0.56, k / 2) * lerp(0.92, 1.04, chance(seed, k, 37)) - from)
    const elbow = (turnLength * Math.cos(rise)) / turn
    const full = turnLength + Math.max(0.02, climb - elbow - domeOf(r))
    dir.copy(out).multiplyScalar(Math.cos(rise)).addScaledVector(UP, Math.sin(rise)).normalize()
    up.copy(UP).addScaledVector(dir, -dir.y).normalize()
    column(c, { length: lerp(radius * 0.6, full, g), radius: r, turn, turnLength, slump: reach < wanted - 0.005 ? 0 : wilt * 0.12 + collapse * 0.45, cork: -9 })
  }
}
