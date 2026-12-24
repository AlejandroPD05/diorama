import { Vector3 } from 'three'
import { clamp, clamp01 } from '@/core/math'
import { hash32 } from '@/core/rng'
import { interiorRadiusAt, CONTAINERS } from '@/domain/containers'
import type { ContainerKind } from '@/domain/types'
import { bendAt, type BendPoint } from './bend'
import type { InstanceSink } from './pool'

/** Azar por índice: el valor de la hoja i no depende de cuántas hojas haya. */
export function chance(seed: number, i: number, channel: number): number {
  return hash32(seed, i, channel) / 4294967296
}

/** Interior del recipiente y suelo, en coordenadas de mundo. */
export interface Habitat {
  kind: ContainerKind
  ground: (x: number, z: number) => number
}

/** Si el punto sobresale del interior lo desplaza hacia dentro. Devuelve la distancia corregida. */
export function pullInside(kind: ContainerKind, p: Vector3, margin: number): number {
  const spec = CONTAINERS[kind]
  let moved = 0
  const top = spec.height - margin
  if (p.y > top) {
    moved += p.y - top
    p.y = top
  }
  const f = spec.footprint
  if (f.shape === 'rect') {
    const x = clamp(p.x, -f.halfX + margin, f.halfX - margin)
    const z = clamp(p.z, -f.halfZ + margin, f.halfZ - margin)
    moved += Math.hypot(x - p.x, z - p.z)
    p.x = x
    p.z = z
    return moved
  }
  const limit = Math.max(0.02, interiorRadiusAt(kind, Math.max(0, p.y)) - margin)
  const r = Math.hypot(p.x, p.z)
  if (r > limit) {
    p.x *= limit / r
    p.z *= limit / r
    moved += r - limit
  }
  return moved
}

const X = new Vector3()
const Y = new Vector3()
const Z = new Vector3()
const tip = new Vector3()
const probe = new Vector3()
const bend: BendPoint = { z: 0, y: 0, angle: 0 }

export interface LeafSpec {
  /** Punto de inserción (mundo). */
  p: Vector3
  /** Dirección inicial del limbo (mundo, unitaria). */
  dir: Vector3
  /** Orientación del haz; se ortogonaliza contra `dir`. */
  up: Vector3
  length: number
  /** Multiplicador de anchura del limbo. */
  width: number
  arch: number
  curl: number
  fold: number
  phase: number
  yellow: number
  brown: number
  young: number
  light: number
  /** Cota de la base de la planta para el balanceo. */
  baseY: number
  sway: number
}

function frame(dir: Vector3, up: Vector3): void {
  Z.copy(dir).normalize()
  Y.copy(up).addScaledVector(Z, -up.dot(Z))
  if (Y.lengthSq() < 1e-6) Y.set(Z.z, 0, -Z.x).addScaledVector(Z, -(Z.z * Z.x - Z.x * Z.z))
  if (Y.lengthSq() < 1e-6) Y.set(1, 0, 0)
  Y.normalize()
  X.crossVectors(Y, Z)
}

function axisPoint(p: Vector3, length: number, arch: number, curl: number, s: number, out: Vector3): Vector3 {
  bendAt(arch, curl, s, bend)
  return out.copy(p).addScaledVector(Z, bend.z * length).addScaledVector(Y, bend.y * length)
}

function write(sink: InstanceSink, p: Vector3, sx: number, sy: number, sz: number, b: [number, number, number, number], t: [number, number, number, number], baseY: number, sway: number): void {
  const i = sink.next()
  const m = sink.arrays[0]!
  const o = i * 16
  m[o] = X.x * sx; m[o + 1] = X.y * sx; m[o + 2] = X.z * sx; m[o + 3] = 0
  m[o + 4] = Y.x * sy; m[o + 5] = Y.y * sy; m[o + 6] = Y.z * sy; m[o + 7] = 0
  m[o + 8] = Z.x * sz; m[o + 9] = Z.y * sz; m[o + 10] = Z.z * sz; m[o + 11] = 0
  m[o + 12] = p.x; m[o + 13] = p.y; m[o + 14] = p.z; m[o + 15] = 1
  sink.arrays[1]!.set(b, i * 4)
  sink.arrays[2]!.set(t, i * 4)
  sink.arrays[3]![i * 2] = baseY
  sink.arrays[3]![i * 2 + 1] = sway
}

/**
 * Añade una hoja. Si el ápice quedaría bajo tierra o fuera del cristal, corrige dirección, arco y longitud
 * en unas pocas iteraciones, como hace una hoja real al apoyarse.
 */
export function emitLeaf(sink: InstanceSink, h: Habitat, leaf: LeafSpec): void {
  if (leaf.length < 0.004) return
  const { p, dir, up } = leaf
  pullInside(h.kind, p, 0.03)
  let { length, arch } = leaf
  frame(dir, up)
  const reach = leaf.width * length * 0.12
  for (let k = 0; k < 5; k++) {
    axisPoint(p, length, arch, leaf.curl, 1, tip)
    probe.copy(tip)
    const outside = pullInside(h.kind, probe, 0.02 + reach)
    const floor = h.ground(tip.x, tip.z) + 0.012
    const buried = floor - tip.y
    if (outside < 1e-3 && buried < 1e-3) break
    if (outside >= 1e-3) {
      dir.addScaledVector(probe.sub(tip), 1.15 / length).normalize()
      length *= 0.95
      arch *= 1.04
    }
    if (buried >= 1e-3) {
      arch *= 0.72
      dir.y += (buried / length) * 0.9
      dir.normalize()
    }
    frame(dir, up)
  }
  write(sink, p, length * leaf.width, length, length, [arch, leaf.curl, leaf.fold, leaf.phase],
    [clamp01(leaf.yellow), clamp01(leaf.brown), clamp01(leaf.young), clamp01(leaf.light)], leaf.baseY, leaf.sway)
}

export interface StemSpec {
  p: Vector3
  dir: Vector3
  /** Lado contrario a la curvatura: con arch > 0 el tallo se aleja de `up`. */
  up: Vector3
  length: number
  arch: number
  /** Radios en la base y en la punta (dm). */
  r0: number
  r1: number
  phase: number
  yellow: number
  brown: number
  woody: number
  light: number
  baseY: number
  sway: number
}

/** Añade un tramo de tallo y mueve `p` y `dir` a su extremo, para encadenar tramos sin costuras. */
export function emitStem(sink: InstanceSink, s: StemSpec): void {
  if (s.length < 1e-4) return
  frame(s.dir, s.up)
  write(sink, s.p, s.length, s.length, s.length, [s.arch, s.r1 / Math.max(1e-5, s.r0), s.r0 / s.length, s.phase],
    [clamp01(s.yellow), clamp01(s.brown), clamp01(s.woody), clamp01(s.light)], s.baseY, s.sway)
  axisPoint(s.p, s.length, s.arch, 0, 1, tip)
  s.p.copy(tip)
  s.dir.copy(Z).multiplyScalar(Math.cos(bend.angle)).addScaledVector(Y, -Math.sin(bend.angle)).normalize()
}

/** Instancia genérica sin correcciones: hongos, hojarasca y mechones de musgo. */
export function emitFree(
  sink: InstanceSink, p: Vector3, dir: Vector3, up: Vector3, sx: number, sy: number, sz: number,
  b: [number, number, number, number], t: [number, number, number, number], baseY: number, sway: number,
): void {
  frame(dir, up)
  write(sink, p, sx, sy, sz, b, t, baseY, sway)
}

