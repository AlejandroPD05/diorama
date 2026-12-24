import { Vector3 } from 'three'
import type { MeshBuilder } from '../../core/leafGeometry'

const P = new Vector3()
const Q = new Vector3()
const S = new Vector3()
const A = new Vector3()
const N = new Vector3()
const EPS = 1e-3

export type Surface = (s: number, a: number, out: Vector3) => Vector3

/**
 * Superficie paramétrica con normal por diferencias: las costuras quedan lisas sin soldarlas. `a` crece en
 * sentido horario visto desde +Z (x = sen a, y = cos a), con lo que la cara vista es la exterior.
 */
export function loft(b: MeshBuilder, rows: readonly number[], cols: readonly number[], point: Surface, uv: (s: number, a: number) => [number, number]): void {
  const start = b.positions.length / 3
  const last = rows[rows.length - 1]!
  for (const s of rows) {
    for (const a of cols) {
      point(s, a, P)
      const [u, v] = uv(s, a)
      b.vertex(P.x, P.y, P.z, u, v)
      // En el ápice la sección es un punto: se mide la normal un poco antes.
      const at = Math.min(s, last - 2 * EPS)
      S.copy(point(at + EPS, a, Q)).sub(point(at - EPS, a, P))
      A.copy(point(at, a + EPS, Q)).sub(point(at, a - EPS, P))
      N.crossVectors(S, A).normalize()
      b.normals.push(N.x, N.y, N.z)
    }
  }
  b.grid(start, rows.length, cols.length)
}

/** Espina plana de un triángulo (o dos tramos si lleva curva). La normal se fija para que brille como un cilindro fino. */
export function spine(b: MeshBuilder, from: Vector3, to: Vector3, width: number, side: Vector3, normal: Vector3, u: number, bow?: Vector3): void {
  const put = (p: Vector3, v: number) => {
    const i = b.vertex(p.x, p.y, p.z, u, v)
    b.normals.push(normal.x, normal.y, normal.z)
    return i
  }
  const w = S.copy(side).normalize().multiplyScalar(width)
  const base0 = put(P.copy(from).sub(w), 0)
  const base1 = put(P.copy(from).add(w), 0)
  if (!bow) {
    b.indices.push(base0, base1, put(to, 1))
    return
  }
  Q.copy(from).add(to).multiplyScalar(0.5).add(bow)
  const mid0 = put(P.copy(Q).addScaledVector(w, -0.72), 0.5)
  const mid1 = put(P.copy(Q).addScaledVector(w, 0.72), 0.5)
  b.indices.push(base0, base1, mid1, base0, mid1, mid0, mid0, mid1, put(to, 1))
}

export const range = (from: number, to: number, steps: number): number[] => Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps)
