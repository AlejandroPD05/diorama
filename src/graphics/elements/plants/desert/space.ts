import { Vector3 } from 'three'
import { emitStem, pullInside } from '../../core/emit'
import type { InstanceSink } from '../../core/pool'
import type { PlantContext } from '../context'

const probe = new Vector3()

/** Altura libre sobre `p` para un cuerpo rígido de ese radio: un cactus no se dobla contra la tapa, se queda corto. */
export function headroom(c: PlantContext, p: Vector3, radius: number, wanted: number): number {
  const step = 0.05
  for (let h = step; h < wanted; h += step) {
    probe.set(p.x, p.y + h, p.z)
    if (pullInside(c.h.kind, probe, radius) > 1e-3) return Math.max(0.04, h - step)
  }
  return wanted
}

/** Adelgaza o engorda la última hoja añadida: en una suculenta la sed se ve antes en el grosor que en el porte. */
export function setThickness(sink: InstanceSink, k: number): void {
  const o = (sink.count - 1) * 16 + 4
  const m = sink.arrays[0]!
  for (let j = 0; j < 3; j++) m[o + j] = m[o + j]! * k
}

const at = new Vector3()
const axis = new Vector3()
const ref = new Vector3(1, 0, 0)

/** Tallo corto y leñoso donde se insertan las hojas de una roseta: sin él se vería el hueco entre sus bases. */
export function rosetteStem(c: PlantContext, center: Vector3, radius: number, height: number): void {
  const buried = radius * 0.8
  c.toWorld(axis.set(0, 1, 0))
  at.copy(center).addScaledVector(axis, -buried)
  emitStem(c.stems, {
    p: at, dir: axis, up: ref, length: height + buried, arch: 0, r0: radius, r1: radius * 0.2, phase: 0.4,
    yellow: 0, brown: Math.max(0.2, c.vigor.brown), woody: 0.8, light: 0.7, baseY: c.origin.y, sway: 0,
  })
}
