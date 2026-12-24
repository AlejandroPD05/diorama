import { BufferAttribute, BufferGeometry, CatmullRomCurve3, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { clamp01, lerp, smoothstep } from '@/core/math'
import { createRng, type Rng } from '@/core/rng'
import type { WoodVariant } from '@/domain/types'
import { weldSeam } from '../core/leafGeometry'
import { fbm3, noise3, ridge } from './noise'

/** aWood = (cavidad 0–1, madera expuesta 0–1, tono: 0 corteza oscura, 1 madera de deriva). */
class WoodMesh {
  private readonly position: number[] = []
  private readonly wood: number[] = []
  private readonly uv: number[] = []

  push(p: Vector3, cavity: number, exposed: number, tone: number, u: number, v: number): void {
    this.position.push(p.x, p.y, p.z)
    this.wood.push(cavity, exposed, tone)
    this.uv.push(u, v)
  }

  build(rows: number, cols: number, closed = false): BufferGeometry {
    const index: number[] = []
    for (let r = 0; r < rows - (closed ? 0 : 1); r++) {
      for (let c = 0; c < cols - 1; c++) {
        const a = r * cols + c
        const b = ((r + 1) % rows) * cols + c
        index.push(a, b, b + 1, a, b + 1, a + 1)
      }
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.position), 3))
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2))
    g.setAttribute('aWood', new BufferAttribute(new Float32Array(this.wood), 3))
    g.setIndex(index)
    g.computeVertexNormals()
    weldSeam(g, 0, rows, cols)
    return g
  }
}

interface LimbOptions {
  points: Vector3[]
  radius: (t: number) => number
  rows: number
  cols: number
  seed: number
  tone: number
  /** Profundidad relativa de las estrías y torsión del grano (rad por dm). */
  groove: number
  twist: number
  /** El extremo final termina roto en vez de afilado. */
  broken?: boolean
}

/** Rama o raíz: barrido con marco transportado, sección irregular y grano helicoidal. */
function limb(o: LimbOptions): BufferGeometry {
  const curve = new CatmullRomCurve3(o.points, false, 'centripetal')
  const mesh = new WoodMesh()
  const length = curve.getLength()
  const tangent = new Vector3()
  const normal = new Vector3(0.31, 0.9, 0.28)
  const binormal = new Vector3()
  const centre = new Vector3()
  const p = new Vector3()
  for (let r = 0; r <= o.rows; r++) {
    const t = r / o.rows
    curve.getPointAt(t, centre)
    curve.getTangentAt(t, tangent)
    normal.addScaledVector(tangent, -normal.dot(tangent)).normalize()
    binormal.crossVectors(normal, tangent)
    const along = t * length
    const base = o.radius(t) * (1 + 0.16 * noise3(along * 5, o.seed * 0.01, 3.3, o.seed))
    for (let c = 0; c <= o.cols; c++) {
      const a = ((c % o.cols) / o.cols) * Math.PI * 2
      const twisted = a + along * o.twist
      const cx = Math.cos(twisted), sx = Math.sin(twisted)
      const groove = ridge(noise3(cx * 2.1, sx * 2.1, along * 1.3, o.seed + 5) * 2.2, 2.2)
      const lump = noise3(cx * 1.1, sx * 1.1, along * 3.2, o.seed + 9)
      let radius = base * (1 + lump * 0.2 - groove * o.groove)
      let shift = 0
      if (o.broken && t > 0.9) shift = noise3(cx * 2.7, sx * 2.7, 1, o.seed + 17) * base * 2.4 * ((t - 0.9) * 10)
      if (o.broken && t < 0.05) shift = noise3(cx * 2.7, sx * 2.7, 5, o.seed + 19) * base * 1.6 * (1 - t * 20)
      if (t === 0) radius *= 0.3
      if (t === 1) radius *= o.broken ? 0.35 : 0.05
      p.copy(centre).addScaledVector(normal, Math.cos(a) * radius).addScaledVector(binormal, Math.sin(a) * radius).addScaledVector(tangent, shift)
      mesh.push(p, clamp01(0.85 - groove * 0.75 + lump * 0.2), o.broken ? smoothstep(0.93, 0.99, t) : 0, o.tone, twisted * base * 2, along)
    }
  }
  return mesh.build(o.rows + 1, o.cols + 1)
}

const joined = (parts: BufferGeometry[]): BufferGeometry => {
  const g = mergeGeometries(parts)
  if (!g) throw new Error('No se pudieron unir las piezas de madera')
  for (const p of parts) p.dispose()
  g.computeBoundingSphere()
  return g
}

export const TRUNK_LENGTH = 1.5
export const TRUNK_RADIUS = 0.185

/** Tronco caído y hueco: corteza en placas, extremos astillados y cavidad interior visible. */
function trunk(seed: number): BufferGeometry {
  const rng = createRng(seed)
  const n = seed % 65521
  const mesh = new WoodMesh()
  const cols = 88
  const outer = 66, rim = 4, inner = 13
  const bow = rng.range(-0.05, 0.05)
  const sag = rng.range(0.0, 0.04)
  const taper = rng.range(0.74, 0.88)
  const half = TRUNK_LENGTH / 2
  const jag = (a: number, end: number, depth: number) => {
    const c = Math.cos(a), s = Math.sin(a)
    const coarse = noise3(c * 1.3 + end * 9, s * 1.3, 2.2, n + 3) * 0.13
    const splinter = Math.abs(noise3(c * 7 + end * 9, s * 7, 4.1, n + 4)) * 0.075
    return coarse + splinter * (1 - depth * 0.6) + depth * 0.03
  }
  const p = new Vector3()
  const place = (x: number, a: number, radius: number) => {
    const u = x / half
    p.set(x, Math.cos(a) * radius - sag * u * u, -Math.sin(a) * radius + bow * u * u)
  }
  const shell = (x: number, a: number) => {
    const c = Math.cos(a), s = Math.sin(a)
    const t = (x + half) / TRUNK_LENGTH
    const R = TRUNK_RADIUS * lerp(1, taper, t)
    const wobble = noise3(c * 1.2, s * 1.2, x * 1.4, n) * 0.11 + Math.exp(-Math.pow((x + half * 0.92) / 0.2, 2)) * 0.14 * (0.6 + 0.4 * Math.cos(a * 3 + 1))
    // Placas de corteza: surcos largos en el sentido del tronco, cortados por fisuras transversales.
    const warp = noise3(c * 3, s * 3, x * 3.1, n + 21) * 0.35
    const long = ridge(noise3(c * 4.6 + warp, s * 4.6 + warp, x * 1.5, n + 11) * 2.9, 2)
    const cross = ridge(noise3(c * 3.4, s * 3.4, x * 9 + warp * 2, n + 12) * 4, 3) * 0.5
    const fine = fbm3(c * 9, s * 9, x * 12, n + 13, 2)
    const furrow = Math.min(1, long + cross)
    // Zonas donde la corteza se ha desprendido.
    const bare = smoothstep(0.32, 0.44, noise3(c * 1.5 + 7, s * 1.5, x * 1.9, n + 14))
    const bark = (1 - furrow) * 0.021 + fine * 0.006
    return { radius: R * (1 + wobble) + lerp(bark, 0.002 + fine * 0.002, bare), cavity: lerp(clamp01(1 - furrow * 0.85 + fine * 0.25), 0.72, bare), bare }
  }
  const thickness = (x: number, a: number) => 0.045 + 0.018 * noise3(Math.cos(a) * 2, Math.sin(a) * 2, x * 3, n + 30)
  const rows = outer + rim + inner + rim
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const a = ((c % cols) / cols) * Math.PI * 2
      const x0 = (d: number) => -half + jag(a, 0, d)
      const x1 = (d: number) => half - jag(a, 1, d)
      const u = (c / cols) * 1.2
      if (r < outer) {
        const x = lerp(x0(0), x1(0), r / (outer - 1))
        const s = shell(x, a)
        place(x, a, s.radius)
        mesh.push(p, s.cavity, s.bare * 0.75, 0, u, x)
      } else if (r < outer + rim || r >= outer + rim + inner) {
        const last = r < outer + rim
        const k = last ? (r - outer + 1) / (rim + 1) : 1 - (r - outer - rim - inner + 1) / (rim + 1)
        const x = last ? x1(k) : x0(k)
        const s = shell(x, a)
        place(x, a, s.radius - (thickness(x, a) + 0.018) * k)
        mesh.push(p, 0.75 - 0.3 * Math.abs(noise3(Math.cos(a) * 11, Math.sin(a) * 11, k * 4, n + 8)), 1, 0, u, x)
      } else {
        const k = (r - outer - rim) / (inner - 1)
        const x = lerp(x1(1), x0(1), k)
        const s = shell(x, a)
        const depth = Math.min(x1(1) - x, x - x0(1))
        place(x, a, Math.max(0.03, s.radius - thickness(x, a) - 0.02 - 0.012 * Math.abs(noise3(Math.cos(a) * 6, Math.sin(a) * 6, x * 3, n + 33))))
        mesh.push(p, lerp(0.6, 0.06, smoothstep(0, 0.32, depth)), 0.85, 0, u, x)
      }
    }
  }
  const parts = [mesh.build(rows, cols + 1, true)]
  const stubs = rng.int(1, 2)
  for (let i = 0; i < stubs; i++) {
    const x = rng.range(-0.35, 0.45)
    const a = rng.range(-0.9, 0.9) + (i ? Math.PI * 0.35 : 0)
    const dir = new Vector3(rng.range(0.2, 0.7), Math.cos(a), Math.sin(a)).normalize()
    const from = new Vector3(x, Math.cos(a) * TRUNK_RADIUS * 0.6, Math.sin(a) * TRUNK_RADIUS * 0.6)
    const len = rng.range(0.2, 0.34)
    parts.push(limb({
      points: [from, from.clone().addScaledVector(dir, len * 0.55), from.clone().addScaledVector(dir, len).add(new Vector3(0.03, 0.02, 0))],
      radius: (t) => lerp(0.062, 0.03, Math.pow(t, 0.6)), rows: 16, cols: 18, seed: n + 50 + i, tone: 0.12, groove: 0.22, twist: 2, broken: true,
    }))
  }
  return joined(parts)
}

/** Paseo aleatorio suave con tendencia, base de ramas y raíces. */
function wander(rng: Rng, from: Vector3, dir: Vector3, length: number, steps: number, jitter: number, pull: (p: Vector3, t: number) => Vector3): Vector3[] {
  const points = [from.clone()]
  const p = from.clone()
  const d = dir.clone().normalize()
  for (let i = 1; i <= steps; i++) {
    d.add(new Vector3(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).multiplyScalar(jitter)).add(pull(p, i / steps)).normalize()
    p.addScaledVector(d, length / steps)
    points.push(p.clone())
  }
  return points
}

/** Madera de deriva: eje sinuoso apoyado en el suelo, dos o tres horquillas alzadas y puntas rotas. */
function branch(seed: number): BufferGeometry {
  const rng = createRng(seed)
  const n = seed % 65521
  const parts: BufferGeometry[] = []
  const stay = (target: number) => (p: Vector3) => new Vector3(0, (target - p.y) * 1.4, 0)
  const main = wander(rng, new Vector3(-0.62, -0.03, rng.range(-0.05, 0.05)), new Vector3(1, 0.18, rng.range(-0.2, 0.2)), 1.32, 7, 0.24, stay(0.09))
  const mainRadius = (t: number) => 0.062 * Math.pow(1 - t * 0.86, 0.8) + 0.006
  parts.push(limb({ points: main, radius: mainRadius, rows: 72, cols: 22, seed: n, tone: 1, groove: 0.26, twist: 5, broken: true }))
  const curve = new CatmullRomCurve3(main, false, 'centripetal')
  const forks = rng.int(3, 4)
  for (let i = 0; i < forks; i++) {
    const t = lerp(0.2, 0.82, (i + rng.range(0.1, 0.8)) / forks)
    const from = curve.getPointAt(t)
    const tangent = curve.getTangentAt(t)
    const side = i % 2 === 0 ? 1 : -1
    const dir = tangent.clone().multiplyScalar(0.75).add(new Vector3(0, rng.range(0.45, 1.1), side * rng.range(0.5, 1)))
    const len = rng.range(0.36, 0.72) * (1 - t * 0.35)
    const r0 = mainRadius(t) * rng.range(0.6, 0.78)
    const points = wander(rng, from, dir, len, 5, 0.3, stay(0.26))
    parts.push(limb({ points, radius: (k) => r0 * Math.pow(1 - k * 0.88, 0.85) + 0.003, rows: 34, cols: 14, seed: n + 70 + i, tone: 1, groove: 0.24, twist: 6, broken: i % 2 === 0 }))
    if (rng.next() > 0.3) {
      const c2 = new CatmullRomCurve3(points, false, 'centripetal')
      const start = c2.getPointAt(0.52)
      const twig = wander(rng, start, c2.getTangentAt(0.52).add(new Vector3(rng.range(-0.5, 0.5), 0.6, -side * 0.7)), len * 0.5, 4, 0.34, () => new Vector3())
      parts.push(limb({ points: twig, radius: (k) => r0 * 0.42 * (1 - k * 0.85) + 0.0025, rows: 20, cols: 9, seed: n + 90 + i, tone: 1, groove: 0.18, twist: 6 }))
    }
  }
  return joined(parts)
}

/** Maraña de raíces: arrancan de un tocón retorcido, se arquean y acaban enterradas. */
function roots(seed: number): BufferGeometry {
  const rng = createRng(seed)
  const n = seed % 65521
  const parts: BufferGeometry[] = []
  const lean = new Vector3(rng.range(-0.35, 0.35), 1, rng.range(-0.35, 0.35))
  const stump = wander(rng, new Vector3(0, 0.02, 0), lean, 0.42, 4, 0.16, () => new Vector3())
  parts.push(limb({ points: stump, radius: (t) => lerp(0.105, 0.058, Math.pow(t, 0.7)), rows: 30, cols: 28, seed: n, tone: 0.45, groove: 0.34, twist: 5, broken: true }))
  const stem = new CatmullRomCurve3(stump, false, 'centripetal')
  const count = rng.int(14, 16)
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + rng.range(-0.3, 0.3)
    const from = stem.getPointAt(rng.range(0.12, 0.62))
    const reach = rng.range(0.3, 0.7)
    const lift = rng.range(-0.05, 0.12)
    const out = new Vector3(Math.cos(a), 0, Math.sin(a))
    const across = new Vector3(-out.z, 0, out.x)
    const sway = rng.range(-0.22, 0.22)
    const points = [
      from,
      from.clone().addScaledVector(out, reach * 0.24).addScaledVector(across, sway * 0.6).add(new Vector3(0, lift * 0.6, 0)),
      new Vector3(from.x * 0.5, from.y * 0.62 + lift * 0.35, from.z * 0.5).addScaledVector(out, reach * 0.52).addScaledVector(across, sway + rng.range(-0.06, 0.06)),
      new Vector3(from.x * 0.3, from.y * 0.3 + rng.range(-0.01, 0.06), from.z * 0.3).addScaledVector(out, reach * 0.67).addScaledVector(across, sway * 0.9 + rng.range(-0.1, 0.1)),
      new Vector3(0, rng.range(-0.02, 0.05), 0).addScaledVector(out, reach * 0.84).addScaledVector(across, sway * 0.4 + rng.range(-0.09, 0.09)),
      new Vector3(0, -0.3, 0).addScaledVector(out, reach * 1.02).addScaledVector(across, sway * 0.2),
    ]
    const r0 = lerp(0.011, 0.05, Math.pow(rng.next(), 1.7))
    parts.push(limb({ points, radius: (t) => r0 * Math.pow(1 - t * 0.78, 0.9), rows: 40, cols: 10, seed: n + 10 + i, tone: 0.45, groove: 0.3, twist: rng.range(3, 8) }))
    if (rng.next() > 0.35) {
      const main = new CatmullRomCurve3(points, false, 'centripetal')
      const s = main.getPointAt(rng.range(0.4, 0.6))
      const b = a + rng.range(0.5, 1) * (rng.next() > 0.5 ? 1 : -1)
      const o2 = new Vector3(Math.cos(b), 0, Math.sin(b))
      const l2 = rng.range(0.2, 0.36)
      parts.push(limb({
        points: [s, s.clone().addScaledVector(o2, l2 * 0.4).add(new Vector3(0, 0.02, 0)), s.clone().addScaledVector(o2, l2 * 0.8).setY(s.y * 0.35), s.clone().addScaledVector(o2, l2).setY(-0.16)],
        radius: (t) => r0 * 0.48 * (1 - t * 0.6), rows: 18, cols: 7, seed: n + 40 + i, tone: 0.45, groove: 0.22, twist: 6,
      }))
    }
  }
  return joined(parts)
}

export function woodGeometry(variant: WoodVariant, seed: number): BufferGeometry {
  if (variant === 'trunk') return trunk(seed)
  if (variant === 'branch') return branch(seed)
  return roots(seed)
}
