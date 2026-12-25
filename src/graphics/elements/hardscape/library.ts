import { Matrix4, Quaternion, Euler, Vector3, type BufferGeometry } from 'three'
import { clamp, clamp01, lerp, smoothstep } from '@/core/math'
import { createRng, hash32 } from '@/core/rng'
import { footprintHalfExtent } from '@/domain/containers'
import type { DioramaDesign, DioramaElement, RockElement, RockVariant, WoodElement, WoodVariant } from '@/domain/types'
import { mossThinning } from '@/graphics/shared/detail'
import { KeyedCache } from '../core/cache'
import { emitFree } from '../core/emit'
import { groundSampler, ReliefMap, terrainStamp } from '../core/ground'
import { InstanceSink } from '../core/pool'
import { noise3 } from './noise'
import { PEBBLE_SHAPES, rockGeometry } from './rockGeometry'
import { woodGeometry } from './woodGeometry'

export type HardElement = RockElement | WoodElement
export const isHard = (e: DioramaElement): e is HardElement => e.category === 'rock' || e.category === 'wood'

/** Modelos distintos por variante. Acotarlo permite reutilizar geometrías al duplicar elementos. */
const BUCKETS = 24

export const hardKey = (e: Pick<HardElement, 'category' | 'variant' | 'seed'>) => `${e.category}:${e.variant}:${hash32(e.seed) % BUCKETS}`

/** Geometrías y mechones de musgo por variante y semilla. Los cantos rodados guardan piezas sueltas. */
export const hardGeometry = new KeyedCache<BufferGeometry>(
  (key) => {
    const [category, variant, bucket] = key.split(':') as ['rock' | 'wood', RockVariant | WoodVariant, string]
    const seed = hash32(Number(bucket), variant.length * 7919 + 13)
    return category === 'rock' ? rockGeometry(variant as RockVariant, seed) : woodGeometry(variant as WoodVariant, seed)
  },
  (g) => g.dispose(),
)

export const pebbleKeys = (seed: number) => Array.from({ length: PEBBLE_SHAPES }, (_, i) => `rock:pebbles:${(hash32(seed) + i * 5) % BUCKETS}`)

/** Altura del origen del modelo sobre el terreno, semiejes de apoyo (dm a escala 1) y cuánto sigue la pendiente. */
const SEAT: Record<RockVariant | WoodVariant, { lift: number; fitX: number; fitZ: number; follow: number }> = {
  boulder: { lift: 0.06, fitX: 0.25, fitZ: 0.25, follow: 0.35 },
  slab: { lift: 0.045, fitX: 0.35, fitZ: 0.25, follow: 0.85 },
  pebbles: { lift: 0, fitX: 0, fitZ: 0, follow: 0 },
  trunk: { lift: 0.1, fitX: 0.55, fitZ: 0.1, follow: 0.95 },
  branch: { lift: 0.02, fitX: 0.45, fitZ: 0.1, follow: 0.95 },
  roots: { lift: 0, fitX: 0.4, fitZ: 0.4, follow: 0.9 },
}

const axis = new Vector3()
const yAxis = new Vector3(0, 1, 0)

export interface GroundTransform {
  position: Vector3
  quaternion: Quaternion
  scale: number
}

/**
 * Transformación con la que se dibuja un elemento duro: posición del contrato (x, superficie + yOffset, z),
 * rotación del usuario y, además, inclinación y hundimiento para que asiente en la pendiente local.
 */
export function groundTransform(e: HardElement, ground: (x: number, z: number) => number): GroundTransform {
  const seat = SEAT[e.variant]
  const quaternion = new Quaternion().setFromEuler(new Euler(e.rotation[0], e.rotation[1], e.rotation[2]))
  let y = ground(e.x, e.z)
  if (seat.follow > 0) {
    const yaw = e.rotation[1]
    const ex = { x: Math.cos(yaw), z: -Math.sin(yaw) }
    const ez = { x: Math.sin(yaw), z: Math.cos(yaw) }
    const fx = seat.fitX * e.scale, fz = seat.fitZ * e.scale
    const xa = ground(e.x - ex.x * fx, e.z - ex.z * fx), xb = ground(e.x + ex.x * fx, e.z + ex.z * fx)
    const za = ground(e.x - ez.x * fz, e.z - ez.z * fz), zb = ground(e.x + ez.x * fz, e.z + ez.z * fz)
    const sx = clamp((xb - xa) / (2 * fx), -0.7, 0.7) * seat.follow
    const sz = clamp((zb - za) / (2 * fz), -0.7, 0.7) * seat.follow
    axis.set(-sx * ex.x - sz * ez.x, 1, -sx * ex.z - sz * ez.z).normalize()
    quaternion.premultiply(new Quaternion().setFromUnitVectors(yAxis, axis))
    y = lerp(y, (xa + xb + za + zb) / 4, 0.5)
  }
  return { position: new Vector3(e.x, y + e.yOffset + seat.lift * e.scale, e.z), quaternion, scale: e.scale }
}

export interface Relief {
  /** Cambia solo si cambian el terreno, la piedra o la madera. */
  key: string
  map: ReliefMap
}

const recent: Relief[] = []

/** Relieve del diseño. Vegetación, setas y hojarasca piden el mismo, así que se recuerdan los últimos. */
export function reliefOf(design: DioramaDesign): Relief {
  const hard = design.elements.filter(isHard).map((e) => [hardKey(e), e.x, e.z, e.yOffset, e.scale, ...e.rotation].join())
  const key = `${terrainStamp(design)}|${hard.join(';')}`
  const known = recent.find((r) => r.key === key)
  if (known) return known
  const relief = { key, map: buildRelief(design) }
  recent.unshift(relief)
  recent.length = Math.min(recent.length, 2)
  return relief
}

/** Mapa de relieve de piedra y madera para que lo vivo trepe por encima. */
function buildRelief(design: DioramaDesign): ReliefMap {
  const map = new ReliefMap(footprintHalfExtent(design.container))
  const ground = groundSampler(design)
  const m = new Matrix4()
  const p = new Vector3()
  const s = new Vector3()
  for (const e of design.elements) {
    if (!isHard(e) || e.variant === 'pebbles') continue
    const key = hardKey(e)
    const g = hardGeometry.retain(key)
    const t = groundTransform(e, ground)
    m.compose(t.position, t.quaternion, s.setScalar(t.scale))
    const a = g.getAttribute('position').array
    for (let i = 0; i < a.length; i += 3) {
      p.set(a[i]!, a[i + 1]!, a[i + 2]!).applyMatrix4(m)
      map.splat(p.x, p.y, p.z)
    }
    hardGeometry.release(key)
  }
  return map
}

/** Cobertura de musgo por pieza: umbral de ruido (menor = más musgo) y densidad de mechones por dm². */
const MOSSY: Partial<Record<string, { threshold: number; density: number; minUp: number }>> = {
  trunk: { threshold: 0.1, density: 3400, minUp: 0.2 },
  roots: { threshold: 0.3, density: 3600, minUp: 0.45 },
  boulder: { threshold: 0.24, density: 4400, minUp: 0.3 },
  slab: { threshold: 0.3, density: 4400, minUp: 0.4 },
}

/** Mechones de musgo asentados en las caras superiores de una pieza, ya en coordenadas de mundo. */
export function emitSurfaceMoss(e: HardElement, t: GroundTransform, sink: InstanceSink): void {
  const cfg = MOSSY[e.variant]
  if (!cfg) return
  const key = hardKey(e)
  const g = hardGeometry.retain(key)
  const pos = g.getAttribute('position'), nor = g.getAttribute('normal')
  const index = g.index!
  const rng = createRng(hash32(e.seed, 77))
  const s1 = e.seed % 65521
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), n = new Vector3(), p = new Vector3(), up = new Vector3(), local = new Vector3()
  const ab = new Vector3(), ac = new Vector3()
  const thin = mossThinning()
  let budget = 0
  for (let i = 0; i < index.count; i += 3) {
    const i0 = index.getX(i), i1 = index.getX(i + 1), i2 = index.getX(i + 2)
    a.fromBufferAttribute(pos, i0)
    b.fromBufferAttribute(pos, i1)
    c.fromBufferAttribute(pos, i2)
    const area = ac.subVectors(c, a).cross(ab.subVectors(b, a)).length() * 0.5 * e.scale * e.scale
    n.fromBufferAttribute(nor, i0).applyQuaternion(t.quaternion)
    if (n.y < cfg.minUp) continue
    budget += (area * cfg.density) / thin.every
    while (budget >= 1) {
      budget -= 1
      const u = rng.next(), v = rng.next() * (1 - u)
      local.copy(a).multiplyScalar(1 - u - v).addScaledVector(b, u).addScaledVector(c, v)
      const field = noise3(local.x * 4.2, local.y * 4.2, local.z * 4.2, s1) * 0.72 + noise3(local.x * 11, local.y * 11, local.z * 11, s1 + 3) * 0.3
      const cover = field - cfg.threshold + (n.y - 0.7) * 0.35
      if (cover < 0) continue
      const border = smoothstep(0, 0.22, cover)
      p.copy(local).multiplyScalar(e.scale).applyQuaternion(t.quaternion).add(t.position)
      const lift = border * 0.012
      p.addScaledVector(n, lift - 0.006)
      const j = rng.next(), k = rng.next(), w = rng.next()
      n.x += (j - 0.5) * 0.9
      n.z += (k - 0.5) * 0.9
      const spin = w * Math.PI * 2
      up.set(Math.cos(spin), 0.1, Math.sin(spin))
      const size = thin.size * lerp(0.016, 0.037, border) * lerp(0.75, 1.1, k)
      emitFree(sink, p, n.normalize(), up, size, size, size, [0.35 + j * 0.6, 0, 0, w], [0, 0, clamp01((1 - border) * 0.3 + field * 0.35), lerp(0.55, 1, border)], p.y, 0)
      n.fromBufferAttribute(nor, i0).applyQuaternion(t.quaternion)
    }
  }
  hardGeometry.release(key)
}
