import {
  CanvasTexture, ClampToEdgeWrapping, Data3DTexture, DataTexture, LinearFilter, LinearMipmapLinearFilter,
  RepeatWrapping, RGBAFormat, UnsignedByteType,
} from 'three'
import { clamp01, lerp, smoothstep } from '@/core/math'
import { createRng, hash32 } from '@/core/rng'

/** Ruido de valor 3D periódico con gradiente analítico (rgb) y valor (a). */
export function createNoise3(): Data3DTexture {
  const n = 64
  const period = 8
  const cell = n / period
  const lattice = new Float32Array(period ** 3)
  const rng = createRng(0x51f15e)
  for (let i = 0; i < lattice.length; i++) lattice[i] = rng.next() * 2 - 1
  const at = (x: number, y: number, z: number) => lattice[(z % period) * period * period + (y % period) * period + (x % period)]!
  const data = new Uint8Array(n * n * n * 4)
  const pack = (v: number) => Math.round((Math.max(-1, Math.min(1, v)) * 0.5 + 0.5) * 255)
  let o = 0
  for (let k = 0; k < n; k++) {
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const xi = Math.floor(i / cell), yi = Math.floor(j / cell), zi = Math.floor(k / cell)
        const fx = i / cell - xi, fy = j / cell - yi, fz = k / cell - zi
        const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10), w = fz * fz * fz * (fz * (fz * 6 - 15) + 10)
        const du = 30 * fx * fx * (fx * (fx - 2) + 1), dv = 30 * fy * fy * (fy * (fy - 2) + 1), dw = 30 * fz * fz * (fz * (fz - 2) + 1)
        const a = at(xi, yi, zi), b = at(xi + 1, yi, zi), c = at(xi, yi + 1, zi), d = at(xi + 1, yi + 1, zi)
        const e = at(xi, yi, zi + 1), f = at(xi + 1, yi, zi + 1), g = at(xi, yi + 1, zi + 1), h = at(xi + 1, yi + 1, zi + 1)
        const x00 = lerp(a, b, u), x10 = lerp(c, d, u), x01 = lerp(e, f, u), x11 = lerp(g, h, u)
        const gx = du * lerp(lerp(b - a, d - c, v), lerp(f - e, h - g, v), w)
        const gy = dv * lerp(x10 - x00, x11 - x01, w)
        const gz = dw * (lerp(x01, x11, v) - lerp(x00, x10, v))
        data[o++] = pack(gx * 0.4)
        data[o++] = pack(gy * 0.4)
        data[o++] = pack(gz * 0.4)
        data[o++] = pack(lerp(lerp(x00, x10, v), lerp(x01, x11, v), w))
      }
    }
  }
  const t = new Data3DTexture(data, n, n, n)
  t.format = RGBAFormat
  t.type = UnsignedByteType
  t.wrapS = t.wrapT = t.wrapR = RepeatWrapping
  t.minFilter = LinearMipmapLinearFilter
  t.magFilter = LinearFilter
  t.generateMipmaps = true
  t.unpackAlignment = 1
  t.needsUpdate = true
  return t
}

/** Distancia al borde de la celda de Voronoi más próxima y tono de la celda. */
export function voronoi(x: number, y: number, seed: number): { edge: number; tone: number } {
  const xi = Math.floor(x), yi = Math.floor(y)
  let f1 = 9, f2 = 9, tone = 0
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const h = hash32(seed, xi + i, yi + j)
      const px = xi + i + (h & 0xffff) / 65536
      const py = yi + j + (h >>> 16) / 65536
      const d = Math.hypot(px - x, py - y)
      if (d < f1) { f2 = f1; f1 = d; tone = (h % 997) / 997 } else if (d < f2) f2 = d
    }
  }
  return { edge: f2 - f1, tone }
}

export interface LeafMaps {
  /** r = nervio, g = moteado del limbo, b = zona variegada, a = 1 */
  mask: DataTexture
  normal: DataTexture
}

interface LeafSample {
  vein: number
  tone: number
  variegation: number
  /** Relieve del haz, 0 = nervio hundido, 1 = limbo abombado. */
  height: number
}

export function bakeLeaf(size: number, sample: (u: number, v: number) => LeafSample, relief: number): LeafMaps {
  const mask = new Uint8Array(size * size * 4)
  const heights = new Float32Array(size * size)
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const s = sample(((i + 0.5) / size) * 2 - 1, (j + 0.5) / size)
      const o = (j * size + i) * 4
      mask[o] = clamp01(s.vein) * 255
      mask[o + 1] = clamp01(s.tone) * 255
      mask[o + 2] = clamp01(s.variegation) * 255
      mask[o + 3] = 255
      heights[j * size + i] = s.height
    }
  }
  const normal = new Uint8Array(size * size * 4)
  const h = (i: number, j: number) => heights[Math.min(size - 1, Math.max(0, j)) * size + Math.min(size - 1, Math.max(0, i))]!
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const dx = (h(i - 1, j) - h(i + 1, j)) * relief * (size / 256)
      const dy = (h(i, j - 1) - h(i, j + 1)) * relief * (size / 256)
      const l = Math.hypot(dx, dy, 1)
      const o = (j * size + i) * 4
      normal[o] = (dx / l * 0.5 + 0.5) * 255
      normal[o + 1] = (dy / l * 0.5 + 0.5) * 255
      normal[o + 2] = (1 / l * 0.5 + 0.5) * 255
      normal[o + 3] = 255
    }
  }
  const make = (data: Uint8Array<ArrayBuffer>) => {
    const t = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType)
    t.wrapS = t.wrapT = ClampToEdgeWrapping
    t.magFilter = LinearFilter
    t.minFilter = LinearMipmapLinearFilter
    t.generateMipmaps = true
    t.anisotropy = 8
    t.needsUpdate = true
    return t
  }
  return { mask: make(mask), normal: make(normal) }
}

export const line = (distance: number, halfWidth: number, soft: number) => 1 - smoothstep(halfWidth, halfWidth + soft, distance)

/**
 * Nerviación pinnada en coordenadas de limbo. Los secundarios salen del nervio medio y se curvan hacia el ápice.
 */
function pinnateVeins(u: number, v: number, count: number, rise: number, curve: number, width: number) {
  const a = Math.abs(u)
  const phase = (v - a * rise - a * a * curve) * count + (u > 0 ? 0.5 : 0)
  const f = Math.abs(phase - Math.round(phase)) / count
  return {
    mid: line(a, width * 1.3 * (1.1 - v * 0.8), width * 1.2),
    side: line(f, width * 0.32 * (1.25 - a), width * 0.75) * smoothstep(1.02, 0.7, a) * smoothstep(0.02, 0.1, v),
    cell: f * count * 2,
  }
}

/** Fittonia: red clara muy densa, con jerarquía de nervios primarios, secundarios y areolas. */
export function fittoniaMaps(): LeafMaps {
  return bakeLeaf(512, (u, v) => {
    const wob = Math.sin(v * 31 + u * 7) * 0.006 + Math.sin(u * 23 - v * 11) * 0.006
    const p = pinnateVeins(u + wob, v + wob, 7, 0.26, 0.12, 0.027)
    const big = voronoi(u * 5.2 + wob * 20, v * 9.5, 11)
    const fine = voronoi(u * 11, v * 20, 23)
    const areole = line(big.edge, 0.012, 0.1) * 0.62
    const net = line(fine.edge, 0.005, 0.13) * 0.24
    const vein = Math.max(p.mid, p.side * 0.98, areole, net)
    return { vein, tone: big.tone * 0.5 + fine.tone * 0.5, variegation: smoothstep(0.5, 0, Math.abs(u)) * 0.6, height: 1 - vein * 0.8 }
  }, 2.6)
}

/** Peperomia: limbo grueso y liso, nervio medio hundido y secundarios casi invisibles, margen pálido. */
export function peperomiaMaps(): LeafMaps {
  return bakeLeaf(256, (u, v) => {
    const p = pinnateVeins(u, v, 5, 0.42, 0.18, 0.03)
    const c = voronoi(u * 7, v * 12, 41)
    const rim = smoothstep(0.86, 1, Math.abs(u))
    return { vein: Math.max(p.mid * 0.85, p.side * 0.3), tone: 0.35 + c.tone * 0.3 + rim * 0.2, variegation: rim, height: 1 - p.mid * 0.5 - p.side * 0.16 + Math.sin(u * 5 + v * 9) * 0.05 }
  }, 3.2)
}

/** Ficus pumila: hoja pequeña, algo rugosa entre nervios. */
export function creeperMaps(): LeafMaps {
  return bakeLeaf(128, (u, v) => {
    const p = pinnateVeins(u, v, 5, 0.3, 0.1, 0.05)
    const c = voronoi(u * 6, v * 9, 57)
    return { vein: Math.max(p.mid, p.side * 0.75), tone: c.tone, variegation: 0, height: 0.7 - Math.max(p.mid, p.side) * 0.5 + smoothstep(0, 0.4, c.edge) * 0.25 }
  }, 3)
}

/** Pinna de helecho: nervio medio y venillas apretadas. */
export function pinnaMaps(): LeafMaps {
  return bakeLeaf(128, (u, v) => {
    const p = pinnateVeins(u, v, 13, 0.16, 0.05, 0.045)
    const c = voronoi(u * 4, v * 14, 71)
    return { vein: Math.max(p.mid * 0.9, p.side * 0.4), tone: c.tone, variegation: 0, height: 1 - p.mid * 0.7 - p.side * 0.35 }
  }, 2.4)
}

/** Extensión en z de los lóbulos basales de la hoja sagitada (en longitudes de limbo). */
export const SAGITTATE_LOBE = 0.42
export const SAGITTATE_HALF_WIDTH = 0.4

/** Syngonium: nervio medio, nervio de cada lóbulo y halo pálido que se difumina hacia el margen. */
export function syngoniumMaps(): LeafMaps {
  return bakeLeaf(512, (u, v) => {
    const x = Math.abs(u) * SAGITTATE_HALF_WIDTH
    const z = v * (1 + SAGITTATE_LOBE) - SAGITTATE_LOBE
    const mid = z > 0 ? line(x, 0.009 * (1.2 - z), 0.008) : 0
    // Nervio basal hacia la punta del lóbulo, con curva suave.
    const lobeX = 0.2 * Math.pow(clamp01(-z / SAGITTATE_LOBE), 0.8)
    const lobe = z <= 0.02 ? line(Math.abs(x - lobeX), 0.007, 0.008) : 0
    const phase = (z - x * 0.75 - x * x * 0.6) * 7 + (u > 0 ? 0.45 : 0)
    const f = Math.abs(phase - Math.round(phase)) / 7
    const upper = z - x * 0.75 > -0.04
    const side = upper ? line(f, 0.0032, 0.007) : 0
    // Nervios de los lóbulos: abanico desde el pecíolo.
    const angle = Math.atan2(x, -z + 1e-4)
    const fan = !upper ? line(Math.abs(Math.sin(angle * 5)) * Math.hypot(x, z) * 0.25, 0.003, 0.007) : 0
    const vein = Math.max(mid, lobe, side * 0.8, fan * 0.7)
    const c = voronoi(u * 15, v * 26, 83)
    const near = Math.min(z > 0 ? x : 1, z <= 0.05 ? Math.abs(x - lobeX) : 1, upper ? f * 1.6 + x * 0.35 : 1)
    const halo = smoothstep(0.075, 0.0, near + (c.tone - 0.5) * 0.035)
    return { vein, tone: c.tone * 0.6 + 0.2, variegation: halo, height: 0.8 - vein * 0.55 + smoothstep(0, 0.3, c.edge) * 0.08 }
  }, 3)
}

/**
 * Lámina de ramitas de Hypnum: eje con ramas pinnadas cubiertas de filidios curvados y solapados.
 * r = luminosidad, g = brote joven, a = recorte. Dos variantes en horizontal.
 */
export function mossFrondTexture(): CanvasTexture {
  const w = 512, h = 512, half = w / 2
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d')
  if (!g) throw new Error('No se pudo crear el lienzo 2D para la textura de musgo')
  const rng = createRng(9187)
  const leaflet = (x: number, y: number, angle: number, len: number, wid: number, light: number, tip: number) => {
    g.save()
    g.translate(x, y)
    g.rotate(angle)
    const grad = g.createLinearGradient(0, 0, len, 0)
    const c = (l: number) => `rgb(${Math.round(clamp01(l) * 255)},${Math.round(clamp01(tip) * 255)},0)`
    grad.addColorStop(0, c(light * 0.45))
    grad.addColorStop(0.55, c(light * 0.9))
    grad.addColorStop(1, c(light * 1.15))
    g.fillStyle = grad
    g.beginPath()
    g.moveTo(0, 0)
    g.bezierCurveTo(len * 0.25, -wid, len * 0.7, -wid * 0.75, len, wid * 0.35)
    g.bezierCurveTo(len * 0.62, wid * 0.45, len * 0.25, wid * 0.8, 0, 0)
    g.fill()
    g.restore()
  }
  /** Ramita: filidios alternos a ambos lados, de la base al ápice, cada uno tapa al anterior. */
  const shoot = (x0: number, y0: number, angle: number, length: number, scale: number, curve: number, light: number) => {
    const n = Math.max(6, Math.round(length / (scale * 2.6)))
    let x = x0, y = y0, a = angle
    for (let i = 0; i < n; i++) {
      const t = i / n
      const size = scale * (1.15 - 0.65 * t)
      const l = light * (0.62 + 0.42 * t) * rng.range(0.84, 1.12)
      leaflet(x, y, a - 0.62 - rng.range(0, 0.25), size * 3.1, size * 0.85, l * 0.88, t)
      leaflet(x, y, a + 0.62 + rng.range(0, 0.25), size * 3.1, size * 0.85, l, t)
      if (i % 2 === 0) leaflet(x, y, a, size * 2.8, size * 0.8, l * 1.12, t)
      x += Math.cos(a) * (length / n)
      y += Math.sin(a) * (length / n)
      a += curve / n
    }
  }
  for (let v = 0; v < 2; v++) {
    g.save()
    g.beginPath()
    g.rect(v * half, 0, half, h)
    g.clip()
    const cx = v * half + half / 2
    const pairs = v === 0 ? 11 : 9
    const bow = v === 0 ? 0.1 : -0.16
    for (let i = 0; i < pairs; i++) {
      const t = (i + 0.4) / pairs
      const y = h - 14 - t * (h * 0.82)
      const x = cx + Math.sin(t * 2.2) * bow * 90
      const reach = (v === 0 ? 122 : 116) * Math.pow(Math.sin(Math.PI * (0.16 + 0.8 * t)), 0.75) * rng.range(0.82, 1.05)
      for (const side of [-1, 1]) {
        const off = side > 0 ? 9 : 0
        shoot(x, y - off, -Math.PI / 2 + side * rng.range(0.8, 1.02), reach, rng.range(5.6, 7), -side * rng.range(0.25, 0.6), 0.78)
      }
    }
    shoot(cx, h - 4, -Math.PI / 2 + bow * 0.5, h * 0.93, 8.5, bow, 0.92)
    g.restore()
  }
  const t = new CanvasTexture(canvas)
  t.wrapS = t.wrapT = ClampToEdgeWrapping
  t.anisotropy = 4
  return t
}
