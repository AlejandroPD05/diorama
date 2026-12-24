import { Vector3 } from 'three'
import { clamp01, lerp, smoothstep } from '@/core/math'
import { chance, emitFree, emitStem, pullInside } from '../../core/emit'
import { GOLDEN, leafTone, type LeafTone, type PlantBuilder, type PlantContext } from '../context'
import { PETAL, STAMEN } from './cactusShape'

const OFFSETS = 5
/** Muestras del perfil desde la coronilla hasta la base enterrada. */
const SAMPLES = 44
const PHI_MAX = 2.7
const profileR = new Float32Array(SAMPLES + 1)
const profileY = new Float32Array(SAMPLES + 1)

const p = new Vector3()
const n = new Vector3()
const up = new Vector3()
const axis = new Vector3()
const side = new Vector3()
const fore = new Vector3()
const center = new Vector3()
const bloom = new Vector3()
const petal = new Vector3()
const tone: LeafTone = { yellow: 0, brown: 0, fallen: false }

interface Head {
  id: number
  radius: number
  height: number
  /** Separación entre tubérculos adultos (dm). */
  pitch: number
  /** Tubérculos nacidos hasta ahora: solo da identidad, cuántos se ven lo decide la superficie. */
  made: number
}

/** Elipsoide del cuerpo principal que tapa la cara interior de los hijuelos. */
interface Host {
  center: Vector3
  radius: number
  height: number
}

const hidden = (h: Host, q: Vector3) => {
  const y = (q.y - h.center.y - h.height * 0.4) / (h.height * 0.6)
  return ((q.x - h.center.x) ** 2 + (q.z - h.center.z) ** 2) / (h.radius * h.radius) + y * y < 0.8
}

function shape(head: Head, squash: number): void {
  for (let j = 0; j <= SAMPLES; j++) {
    const phi = (j / SAMPLES) * PHI_MAX
    const dimple = 0.035 * Math.exp(-Math.pow(phi / 0.3, 2))
    profileR[j] = head.radius * Math.pow(Math.sin(phi), 0.86) * (1 + squash * 0.3 * smoothstep(1.2, 2.3, phi))
    profileY[j] = head.height * (1.2 * (0.5 + 0.5 * Math.cos(phi)) - 0.2 - dimple) * (1 - squash * 0.5)
  }
}

/**
 * Cuerpo de tubérculos en espiral de Fibonacci. Nacen en la coronilla y bajan por el costado: cada uno ocupa la
 * superficie que le toca según su rango, así que el cuerpo crece como el real y ninguno aparece de golpe.
 */
function buildHead(c: PlantContext, head: Head, host?: Host): void {
  const { seed } = c.el
  const { wilt, collapse } = c.vigor
  shape(head, collapse)
  fore.set(1, 0, 0).addScaledVector(axis, -axis.x).normalize()
  side.crossVectors(axis, fore)
  core(c)
  const newest = Math.floor(head.made)
  let area = 0
  let covered = 0
  let j = 0
  for (let k = 0; k < 420; k++) {
    const i = newest - k
    const rank = head.made - i
    const ramp = lerp(0.32, 1, smoothstep(0, 28, rank))
    const cell = head.pitch * head.pitch * 0.866 * ramp * ramp
    covered += k === 0 ? cell * rank : cell
    let t = 0
    for (; j < SAMPLES; j++) {
      const strip = Math.PI * (profileR[j]! + profileR[j + 1]!) * Math.hypot(profileR[j + 1]! - profileR[j]!, profileY[j + 1]! - profileY[j]!)
      if (area + strip >= covered) {
        t = (covered - area) / strip
        break
      }
      area += strip
    }
    if (j >= SAMPLES) break
    const r = lerp(profileR[j]!, profileR[j + 1]!, t), y = lerp(profileY[j]!, profileY[j + 1]!, t)
    if (y < -head.pitch * 0.4) break
    const id = head.id * 4096 + 1024 + i
    const yaw = i * GOLDEN + head.id * 1.7
    const r1 = chance(seed, id, 1), r2 = chance(seed, id, 2), r3 = chance(seed, id, 3)
    const age = clamp01(rank / 150)
    leafTone(c, id, age, tone)
    const slopeR = profileR[j + 1]! - profileR[j]!, slopeY = profileY[j + 1]! - profileY[j]!
    const l = Math.hypot(slopeR, slopeY) || 1
    const cx = Math.cos(yaw), cy = Math.sin(yaw)
    p.copy(center).addScaledVector(axis, y).addScaledVector(fore, cx * r).addScaledVector(side, cy * r)
    // Lo que un hijuelo tiene hundido en el cuerpo principal no se ve.
    if (host && hidden(host, p)) continue
    // Normal del perfil, algo levantada hacia la luz.
    n.copy(axis).multiplyScalar(slopeR / l + 0.18).addScaledVector(fore, (cx * -slopeY) / l + (r1 - 0.5) * 0.14).addScaledVector(side, (cy * -slopeY) / l + (r2 - 0.5) * 0.14).normalize()
    up.copy(axis).addScaledVector(fore, (r2 - 0.5) * 0.9).addScaledVector(side, (r3 - 0.5) * 0.9)
    const born = smoothstep(0, 5, rank)
    const wide = head.pitch * ramp * 0.6 * lerp(0.6, 1, born)
    // Con sed el tubérculo se vacía: baja la altura y las espinas de los vecinos se tocan.
    const tall = head.pitch * lerp(0.62, 0.8, 1 - smoothstep(0, 30, rank)) * ramp * lerp(0.92, 1.1, r3) * (1 - wilt * 0.3 - collapse * 0.3)
    const low = smoothstep(0, head.height * 0.55, y)
    emitFree(c.leaves, p, n, up, wide, wide, tall, [0, 0, 0, r1], [
      clamp01(tone.yellow * 0.8), Math.max(tone.brown, smoothstep(0.75, 1, age) * (1 - low) * 0.45), 1 - smoothstep(2, 34, rank), lerp(0.55, 1, low),
    ], c.origin.y, 0)
  }
}

/** Relleno oscuro bajo los tubérculos, para que entre ellos no se vea el otro lado. */
function core(c: PlantContext): void {
  const stops = [36, 28, 21, 14, 7]
  const dir = new Vector3().copy(axis)
  for (let k = 0; k < stops.length; k++) {
    const a = stops[k]!, b = stops[k + 1] ?? 2
    p.copy(center).addScaledVector(axis, profileY[a]!)
    emitStem(c.stems, {
      p, dir: dir.copy(axis), up, length: profileY[b]! - profileY[a]!, arch: 0, r0: profileR[a]! * 0.96, r1: profileR[b]! * 0.96,
      phase: 0.3, yellow: c.vigor.yellow * 0.5, brown: Math.max(0.35, c.vigor.brown), woody: 0.5, light: 0.1, baseY: c.origin.y, sway: 0,
    })
  }
}

/** Corona de flores pequeñas en las axilas próximas a la coronilla: solo en ejemplares grandes, sanos e hidratados. */
function flowers(c: PlantContext, head: Head): void {
  const { seed } = c.el
  const open = smoothstep(0.84, 0.98, c.v.size) * (1 - smoothstep(0, 0.35, c.vigor.wilt)) * (1 - smoothstep(0, 0.3, c.vigor.yellow))
  if (open < 0.05 || chance(seed, 0, 61) < 0.4) return
  const slots = 9
  const at = 11
  for (let k = 0; k < slots; k++) {
    if (chance(seed, k, 62) < 0.28) continue
    const g = open * lerp(0.62, 1, chance(seed, k, 63))
    const yaw = ((k + chance(seed, k, 64) * 0.5) / slots) * Math.PI * 2
    const cx = Math.cos(yaw), cy = Math.sin(yaw)
    bloom.copy(axis).multiplyScalar(0.95).addScaledVector(fore, cx * 0.62).addScaledVector(side, cy * 0.62).normalize()
    p.copy(center).addScaledVector(axis, profileY[at]!).addScaledVector(fore, cx * profileR[at]!).addScaledVector(side, cy * profileR[at]!).addScaledVector(bloom, head.pitch * 0.2)
    const size = head.pitch * 1.3 * g
    n.crossVectors(bloom, axis).normalize()
    up.crossVectors(n, bloom)
    for (let m = 0; m < 11; m++) {
      const a = (m / 11) * Math.PI * 2 + k
      const spread = lerp(0.2, m % 2 ? 0.85 : 0.6, g)
      petal.copy(n).multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a))
      const outward = petal.clone()
      petal.multiplyScalar(Math.sin(spread)).addScaledVector(bloom, Math.cos(spread))
      outward.addScaledVector(bloom, -outward.dot(bloom) + 0.001)
      emitFree(c.leaves, p, petal, outward, size * 0.2, size * 0.05, size, [0, 0, 0, chance(seed, k * 16 + m, 65)], [0, 0, PETAL, 1], c.origin.y, 0)
    }
    emitFree(c.leaves, p, bloom, up, size * 0.2, size * 0.2, size * 0.62, [0, 0, 0, 0.5], [0, 0, STAMEN, 1], c.origin.y, 0)
  }
}

export const buildCactus: PlantBuilder = (c) => {
  const { seed } = c.el
  const { size } = c.v
  const { wilt, collapse } = c.vigor
  // Sin hojas que perder, la sed se lee en el volumen: el cuerpo se contrae y se hunde.
  const plump = 1 - wilt * 0.16
  const crowded = smoothstep(0.35, 1, size)
  const radius = c.radius * lerp(0.76, 0.56, crowded)
  const turn = chance(seed, 0, 51) * Math.PI * 2
  const sag = collapse * 0.45
  center.copy(c.origin)
  pullInside(c.h.kind, center, radius)
  center.y = c.origin.y
  axis.set(Math.cos(turn) * sag + (chance(seed, 1, 51) - 0.5) * 0.12, 1, Math.sin(turn) * sag + (chance(seed, 2, 51) - 0.5) * 0.12)
  c.toWorld(axis).normalize()
  const pitch = 0.056 * c.el.scale * lerp(0.42, 1, Math.pow(size, 0.8))
  const main: Head = { id: 0, radius: radius * plump, height: c.height * 0.88 * (1 - wilt * 0.14), pitch: pitch * lerp(1, 0.93, wilt), made: 140 * size }
  buildHead(c, main)
  flowers(c, main)
  const host: Host = { center: center.clone(), radius: main.radius, height: main.height * (1 - collapse * 0.5) }
  for (let k = 0; k < OFFSETS; k++) {
    const birth = 0.36 + k * 0.11 + chance(seed, k, 52) * 0.06
    const g = smoothstep(birth, birth + 0.62, size)
    if (g < 0.02) continue
    const yaw = turn + (k * Math.PI * 2 * 2) / OFFSETS + (chance(seed, k, 53) - 0.5) * 0.5
    const r = c.radius * lerp(0.28, 0.37, chance(seed, k, 54)) * Math.sqrt(g)
    axis.set(Math.cos(yaw), 0, Math.sin(yaw))
    c.toWorld(axis)
    center.copy(c.origin).addScaledVector(axis, Math.min(c.radius - r * 1.08, radius * 0.8 + r * 0.5))
    pullInside(c.h.kind, center, r)
    center.y = c.h.ground(center.x, center.z)
    axis.multiplyScalar(0.34 + collapse * 0.3)
    axis.y += 1
    axis.normalize()
    buildHead(c, { id: k + 1, radius: r * plump, height: r * lerp(1.7, 2.1, chance(seed, k, 55)) * (1 - wilt * 0.14), pitch: 0.05 * c.el.scale * lerp(0.4, 1, Math.sqrt(g)) * lerp(0.8, 1, size), made: 60 * g }, host)
  }
}
