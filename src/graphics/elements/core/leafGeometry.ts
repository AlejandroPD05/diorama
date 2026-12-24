import { BufferAttribute, BufferGeometry } from 'three'
import { clamp01, lerp, smoothstep } from '@/core/math'
import { createRng } from '@/core/rng'
import { SAGITTATE_HALF_WIDTH, SAGITTATE_LOBE } from './textures'

/** Constructor mínimo de mallas indexadas con normal explícita o calculada. */
export class MeshBuilder {
  readonly positions: number[] = []
  readonly uvs: number[] = []
  readonly indices: number[] = []
  readonly normals: number[] = []

  vertex(x: number, y: number, z: number, u: number, v: number): number {
    this.positions.push(x, y, z)
    this.uvs.push(u, v)
    return this.positions.length / 3 - 1
  }

  quad(a: number, b: number, c: number, d: number): void {
    this.indices.push(a, b, c, a, c, d)
  }

  /** Rejilla de filas×columnas ya insertada a partir de `start`. */
  grid(start: number, rows: number, cols: number, flip = false): void {
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const a = start + r * cols + c
        if (flip) this.quad(a, a + 1, a + cols + 1, a + cols)
        else this.quad(a, a + cols, a + cols + 1, a + 1)
      }
    }
  }

  build(): BufferGeometry {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3))
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uvs), 2))
    g.setIndex(this.indices)
    if (this.normals.length) g.setAttribute('normal', new BufferAttribute(new Float32Array(this.normals), 3))
    else g.computeVertexNormals()
    return g
  }
}

interface LeafShape {
  rows: number
  /** Columnas por mitad. */
  half: number
  width: (s: number) => number
  /** Pendiente de cada mitad desde el nervio (positivo = V abierta hacia arriba). */
  keel: number
  /** Caída del margen. */
  cup: number
  /** Ondulación del margen. */
  wave: number
  waves: number
  /** Concentra filas en base y ápice (0–1) para redondear los extremos. */
  ends?: number
  /** Abombado de la lámina entre nervios. */
  quilt?: number
}

/** Limbo simple: el nervio central es el eje z y la uv sigue el contorno, así la nerviación encaja siempre. */
export function bladeGeometry(shape: LeafShape): BufferGeometry {
  const b = new MeshBuilder()
  const cols = shape.half * 2 + 1
  for (let r = 0; r <= shape.rows; r++) {
    const even = r / shape.rows
    const s = lerp(even, 0.5 - 0.5 * Math.cos(Math.PI * even), shape.ends ?? 0)
    const w = Math.max(0.0015, shape.width(s))
    for (let c = 0; c < cols; c++) {
      const u = (c - shape.half) / shape.half
      const a = Math.abs(u)
      const x = u * w
      const y = shape.keel * a * w - shape.cup * a * a * w * (1 + a)
        + shape.wave * a * a * Math.sin(s * Math.PI * 2 * shape.waves + (u > 0 ? 1.1 : 0)) * w
        + (shape.quilt ?? 0) * w * Math.sin(a * Math.PI) * (0.6 + 0.4 * Math.sin(s * 34 + a * 4))
      b.vertex(x, y, s, (u + 1) / 2, s)
    }
  }
  b.grid(0, shape.rows + 1, cols)
  return b.build()
}

const ovate = (peak: number, sharp: number) => (s: number) => {
  const t = s < peak ? (s / peak) * 0.5 : 0.5 + ((s - peak) / (1 - peak)) * 0.5
  return Math.pow(Math.max(0, Math.sin(Math.PI * t)), sharp)
}

export function fittoniaLeaf(): BufferGeometry {
  const shape = ovate(0.42, 0.72)
  return bladeGeometry({ rows: 7, half: 2, width: (s) => 0.345 * shape(s) * (s > 0.9 ? lerp(1, 0.8, (s - 0.9) * 10) : 1), keel: 0.3, cup: 0.24, wave: 0.07, waves: 2.3, quilt: 0.03 })
}

/** Obovada y carnosa: más ancha hacia el ápice, que es redondeado y apenas escotado. */
export function peperomiaLeaf(): BufferGeometry {
  return bladeGeometry({
    rows: 12, half: 2, ends: 0.9,
    width: (s) => 0.385 * Math.pow(Math.sin(Math.PI * Math.pow(s, 1.28)), 0.5) * smoothstep(-0.06, 0.34, s),
    keel: 0.42, cup: 0.27, wave: 0.045, waves: 1.2,
  })
}

/** Cordada, de base redondeada y punta corta. */
export function creeperLeaf(): BufferGeometry {
  return bladeGeometry({
    rows: 5, half: 2,
    width: (s) => 0.4 * Math.pow(Math.sin(Math.PI * Math.pow(clamp01(s * 0.96 + 0.04), 0.62)), 0.78),
    keel: 0.18, cup: 0.22, wave: 0.05, waves: 1.6,
  })
}

/** Hojarasca: limbo abarquillado y retorcido. */
export function litterLeaf(): BufferGeometry {
  const shape = ovate(0.45, 0.85)
  return bladeGeometry({ rows: 8, half: 2, ends: 0.4, width: (s) => 0.27 * shape(s) + 0.01, keel: 0.32, cup: -0.12, wave: 0.2, waves: 1.7 })
}

/**
 * Hoja sagitada. Cada mitad es una rejilla entre una curva interior (nervio medio y, por detrás del pecíolo,
 * el seno entre lóbulos) y el contorno exterior.
 */
export function syngoniumLeaf(): BufferGeometry {
  const W = SAGITTATE_HALF_WIDTH
  const L = SAGITTATE_LOBE
  // Contorno exterior desde el ápice hasta la punta del lóbulo.
  const outer: [number, number][] = [
    [0, 1], [0.03, 0.93], [0.085, 0.82], [0.155, 0.68], [0.225, 0.52], [0.285, 0.36], [0.325, 0.21], [0.335, 0.08],
    [0.325, -0.04], [0.335, -0.14], [0.34, -0.24], [0.315, -0.33], [0.265, -0.395], [0.21, -0.415],
  ]
  const inner: [number, number][] = [
    [0, 1], [0, 0.95], [0, 0.86], [0, 0.74], [0, 0.6], [0, 0.45], [0, 0.31], [0, 0.18],
    [0, 0.08], [0, 0.0], [0.045, -0.12], [0.085, -0.23], [0.125, -0.33], [0.17, -0.4],
  ]
  const b = new MeshBuilder()
  const cols = 3
  for (const side of [1, -1]) {
    const start = b.positions.length / 3
    for (let r = 0; r < outer.length; r++) {
      const [ox, oz] = outer[r]!
      const [ix, iz] = inner[r]!
      for (let c = 0; c <= cols; c++) {
        const t = c / cols
        const x = lerp(ix, ox, t)
        const z = lerp(iz, oz, t)
        const lobe = clamp01(-z / L)
        const y = 0.3 * x - 1.05 * x * x + 0.018 * Math.sin(z * 13 + side) * t * t - lobe * lobe * 0.1 + (z > 0 ? 0.012 * Math.sin(x * 9 + z * 21) * t : 0)
        b.vertex(x * side, y, z, (x * side) / W / 2 + 0.5, (z + L) / (1 + L))
      }
    }
    b.grid(start, outer.length, cols + 1, side > 0)
  }
  return b.build()
}

/** Distribución de anchura de la fronde a lo largo del raquis. */
export const frondWidth = (s: number) => {
  if (s < 0.13) return 0
  const t = (s - 0.13) / 0.87
  return Math.min(1, 0.42 + t * 3.2) * Math.pow(1 - t, 0.62) * 1.06 + 0.02
}

/** Fronde pinnada completa: raquis y pinnas alternas algo falciformes, con aurícula y solape. */
export function fernFrond(): BufferGeometry {
  const b = new MeshBuilder()
  const rng = createRng(4417)
  const segments = 11
  for (let r = 0; r <= segments; r++) {
    const s = r / segments
    const radius = 0.0075 * (1.15 - 0.95 * s)
    for (let c = 0; c <= 3; c++) {
      const a = (c / 3) * Math.PI * 2
      b.vertex(Math.sin(a) * radius, Math.cos(a) * radius - radius * 0.6, s, 2.5, s)
    }
  }
  b.grid(0, segments + 1, 4)
  const pairs = 23
  for (let i = 0; i < pairs * 2; i++) {
    const side = i % 2 === 0 ? 1 : -1
    const s = 0.13 + 0.862 * Math.pow((i + 0.6) / (pairs * 2), 0.93)
    const len = 0.118 * frondWidth(s) * rng.range(0.9, 1.06)
    const spacing = (0.87 / pairs) * 1.18
    const wid = Math.min(spacing * 0.45, len * 0.26)
    const forward = lerp(0.08, 0.62, Math.pow(s, 2.2)) + rng.range(-0.05, 0.05)
    const droop = rng.range(0.1, 0.26)
    const twist = rng.range(0.1, 0.42)
    const start = b.positions.length / 3
    const rows = 3
    for (let r = 0; r <= rows; r++) {
      const t = r / rows
      const w = wid * (t < 0.12 ? 0.72 : 1.06 - 0.35 * t) * (r === rows ? 0.05 : r === rows - 1 ? 0.78 : 1)
      const sweep = forward + t * t * 0.22
      const ax = Math.cos(sweep)
      const az = Math.sin(sweep)
      for (let c = 0; c < 3; c++) {
        const u = c - 1
        // La aurícula ensancha la base en el lado superior, rasgo propio de Nephrolepis.
        const ear = u > 0 && r === 0 ? 1.35 : 1
        const px = 0.003 + len * t * ax - u * w * ear * az
        const pz = s + len * t * az + u * w * ear * ax
        const py = -len * droop * t * t + (u === 0 ? -0.0022 : 0.001) + u * w * twist
        b.vertex(side * px, py, pz, (u + 1) / 2, t)
      }
    }
    b.grid(start, rows + 1, 3, side > 0)
  }
  return b.build()
}

/** Tubo unitario: radio 1 y longitud 1 en z. La sección se escala en el vértice. */
export function stemTube(sides = 5, segments = 3): BufferGeometry {
  const b = new MeshBuilder()
  for (let r = 0; r <= segments; r++) {
    for (let c = 0; c <= sides; c++) {
      const a = (c / sides) * Math.PI * 2
      b.vertex(Math.sin(a), Math.cos(a), r / segments, c / sides, r / segments)
      b.normals.push(Math.sin(a), Math.cos(a), 0)
    }
  }
  b.grid(0, segments + 1, sides + 1)
  return b.build()
}

/** Mechón de musgo: láminas cruzadas y arqueadas con recorte por textura; normales abiertas hacia arriba. */
export function mossTuft(): BufferGeometry {
  const b = new MeshBuilder()
  const cards = 3
  for (let i = 0; i < cards; i++) {
    const yaw = (i / cards) * Math.PI * 2 + 0.35 * i
    const lean = 0.75 + (i % 2) * 0.35
    const cy = Math.cos(yaw), sy = Math.sin(yaw)
    const start = b.positions.length / 3
    const wide = 0.27
    const atlas = i % 2 === 0 ? 0 : 0.5
    for (let r = 0; r <= 2; r++) {
      const t = r / 2
      const bend = lean * (0.55 + 0.75 * t)
      const out = Math.sin(bend) * t
      const up = Math.cos(bend * 0.9) * t
      for (let c = 0; c < 2; c++) {
        const u = c * 2 - 1
        // Aquí el eje del mechón es z (crecimiento) para compartir la deformación común.
        b.vertex(cy * out - sy * u * wide, sy * out + cy * u * wide, up, atlas + 0.5 * (c * 0.96 + 0.02), 0.02 + 0.96 * t)
        const n = [cy * 0.5 * t - sy * u * 0.18, sy * 0.5 * t + cy * u * 0.18, 0.86]
        const l = Math.hypot(n[0]!, n[1]!, n[2]!)
        b.normals.push(n[0]! / l, n[1]! / l, n[2]! / l)
      }
    }
    b.grid(start, 3, 2)
  }
  return b.build()
}

/**
 * Seta de altura 1 (a la inserción del sombrero) con sombrero de radio ~0.42.
 * uv.x: 0–1 cutícula, 2–3 láminas, 4–5 pie. uv.y: radio normalizado o altura.
 */
export function mushroomGeometry(): BufferGeometry {
  const b = new MeshBuilder()
  const sectors = 18
  const ring = (radius: number, z: number, uOffset: number, v: number, wobble = 0) => {
    for (let c = 0; c <= sectors; c++) {
      const a = (c / sectors) * Math.PI * 2
      const r = radius * (1 + wobble * Math.sin(a * 3 + 0.7) + wobble * 0.6 * Math.sin(a * 5 + 2))
      b.vertex(Math.sin(a) * r, Math.cos(a) * r, z + wobble * 0.35 * Math.sin(a * 2 + 1.3), uOffset + c / sectors, v)
    }
  }
  const R = 0.42
  let start = 0
  const top: [number, number][] = [[0.004, 0.262], [0.14, 0.248], [0.33, 0.205], [0.56, 0.135], [0.78, 0.05], [0.93, -0.04], [1, -0.105], [0.985, -0.13]]
  for (const [r, z] of top) ring(R * r, 1 + z, 0, r, r * 0.05)
  b.grid(start, top.length, sectors + 1, true)
  start = b.positions.length / 3
  const under: [number, number][] = [[0.985, -0.13], [0.9, -0.085], [0.6, 0.012], [0.25, 0.045], [0.1, 0.03]]
  for (const [r, z] of under) ring(R * r, 1 + z, 2, r, r * 0.05)
  b.grid(start, under.length, sectors + 1, true)
  start = b.positions.length / 3
  const sides = 5
  const stem: [number, number][] = [[0.085, -0.06], [0.062, 0.06], [0.047, 0.3], [0.043, 0.65], [0.05, 1.03]]
  for (const [r, z] of stem) {
    for (let c = 0; c <= sides; c++) {
      const a = (c / sides) * Math.PI * 2
      b.vertex(Math.sin(a) * r, Math.cos(a) * r, z, 4 + c / sides, z)
    }
  }
  b.grid(start, stem.length, sides + 1)
  const g = b.build()
  weldSeam(g, 0, top.length + under.length, sectors + 1)
  return g
}

/** Iguala la normal de la primera y la última columna de una rejilla cerrada para que no se vea la costura. */
export function weldSeam(g: BufferGeometry, start: number, rows: number, cols: number): void {
  const n = g.getAttribute('normal')
  for (let r = 0; r < rows; r++) {
    const a = start + r * cols
    const z = a + cols - 1
    const x = n.getX(a) + n.getX(z), y = n.getY(a) + n.getY(z), w = n.getZ(a) + n.getZ(z)
    const l = Math.hypot(x, y, w) || 1
    n.setXYZ(a, x / l, y / l, w / l)
    n.setXYZ(z, x / l, y / l, w / l)
  }
}
