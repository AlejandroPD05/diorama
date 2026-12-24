import { clamp, clamp01, lerp } from '@/core/math'
import { createRng, type Rng } from '@/core/rng'
import type { SubstrateMaterial } from '@/domain/types'

/**
 * Texturas de sustrato horneadas en CPU: cada material se construye como un montón real de piezas
 * (piedras, granos, fibras, terrones) estampadas con prueba de altura sobre un azulejo periódico.
 * Un azulejo cubre 1 dm.
 */
export const SIZE = 512
const MASK = SIZE - 1
export const GROUND_LAYERS: Record<SubstrateMaterial, number> = { gravel: 0, sand: 1, organic: 2, soil: 3 }

type RGB = readonly [number, number, number]

class Tile {
  readonly height = new Float32Array(SIZE * SIZE)
  readonly color = new Float32Array(SIZE * SIZE * 3)
  private readonly rng: Rng
  private readonly grain: Float32Array

  constructor(rng: Rng, grain: Float32Array) {
    this.rng = rng
    this.grain = grain
  }

  fill(color: RGB, contrast: number): void {
    for (let i = 0; i < SIZE * SIZE; i++) {
      const g = 1 + (this.grain[i]! - 0.5) * contrast
      this.color[i * 3] = color[0] * g
      this.color[i * 3 + 1] = color[1] * g
      this.color[i * 3 + 2] = color[2] * g
      this.height[i] = this.grain[i]! * 0.02
    }
  }

  /** Pieza maciza irregular, vista desde arriba, con perfil abombado de meseta `flat`. */
  lump(rx: number, ry: number, base: number, thick: number, flat: number, color: RGB, speckle: number, rough: number): void {
    const { rng } = this
    const cx = rng.next() * SIZE
    const cy = rng.next() * SIZE
    const rot = rng.next() * Math.PI * 2
    const c = Math.cos(rot)
    const s = Math.sin(rot)
    const a3 = rough * rng.range(-1, 1)
    const b3 = rough * rng.range(-1, 1)
    const a2 = rough * rng.range(-1, 1)
    const tiltX = rng.range(-0.25, 0.25)
    const tiltY = rng.range(-0.25, 0.25)
    const bound = Math.ceil(Math.max(rx, ry) * (1 + rough * 1.6) + 1)
    for (let y = -bound; y <= bound; y++) {
      for (let x = -bound; x <= bound; x++) {
        const u = (x * c + y * s) / rx
        const v = (y * c - x * s) / ry
        const r2 = u * u + v * v
        if (r2 > 2.2) continue
        const r = Math.sqrt(r2) + 1e-4
        const r3 = r2 * r + 1e-4
        const edge = 1 + (a3 * (u * u * u - 3 * u * v * v)) / r3 + (b3 * (3 * u * u * v - v * v * v)) / r3 + (a2 * (u * u - v * v)) / (r2 + 1e-4)
        const d = r / edge
        if (d >= 1) continue
        const px = (Math.floor(cx) + x) & MASK
        const py = (Math.floor(cy) + y) & MASK
        const i = py * SIZE + px
        const g = this.grain[i]!
        const h = base + thick * (Math.sqrt(1 - (flat === 2 ? d * d : Math.pow(d, flat))) + (u * tiltX + v * tiltY) * 0.6 + (g - 0.5) * 0.05)
        if (h <= this.height[i]!) continue
        this.height[i] = h
        // Rebordes algo más oscuros y sucios que la cara expuesta.
        const shade = (1 + (g - 0.5) * speckle) * lerp(1, 0.72, d * d * d)
        this.color[i * 3] = color[0] * shade
        this.color[i * 3 + 1] = color[1] * shade
        this.color[i * 3 + 2] = color[2] * shade
      }
    }
  }

  /** Fibra curva de sección redonda. */
  strand(length: number, width: number, base: number, color: RGB, bend: number): void {
    const { rng } = this
    let x = rng.next() * SIZE
    let y = rng.next() * SIZE
    let a = rng.next() * Math.PI * 2
    const turn = rng.range(-bend, bend)
    const w = Math.ceil(width)
    for (let t = 0; t < length; t++) {
      x += Math.cos(a)
      y += Math.sin(a)
      a += turn + rng.range(-0.06, 0.06)
      const taper = Math.sqrt(1 - Math.abs((t / length) * 2 - 1) * 0.8) * width
      for (let j = -w; j <= w; j++) {
        for (let i = -w; i <= w; i++) {
          const d = Math.hypot(i, j) / taper
          if (d >= 1) continue
          const k = ((Math.floor(y) + j) & MASK) * SIZE + ((Math.floor(x) + i) & MASK)
          const h = base + width * 0.035 * Math.sqrt(1 - d * d)
          if (h <= this.height[k]!) continue
          this.height[k] = h
          const shade = 0.75 + 0.35 * (1 - d) + (this.grain[k]! - 0.5) * 0.3
          this.color[k * 3] = color[0] * shade
          this.color[k * 3 + 1] = color[1] * shade
          this.color[k * 3 + 2] = color[2] * shade
        }
      }
    }
  }
}

/** Ruido fractal periódico por suma de ruidos de valor de periodo entero. */
function tileableGrain(rng: Rng): Float32Array {
  const out = new Float32Array(SIZE * SIZE)
  for (const [period, amp] of [[8, 0.2], [32, 0.2], [128, 0.3], [512, 0.3]] as const) {
    const lattice = Float32Array.from({ length: period * period }, () => rng.next())
    const step = SIZE / period
    for (let y = 0; y < SIZE; y++) {
      const fy = y / step
      const y0 = Math.floor(fy)
      const ty = fy - y0
      const sy = ty * ty * (3 - 2 * ty)
      const r0 = (y0 % period) * period
      const r1 = ((y0 + 1) % period) * period
      for (let x = 0; x < SIZE; x++) {
        const fx = x / step
        const x0 = Math.floor(fx)
        const tx = fx - x0
        const sx = tx * tx * (3 - 2 * tx)
        const c0 = x0 % period
        const c1 = (x0 + 1) % period
        out[y * SIZE + x]! += amp * lerp(lerp(lattice[r0 + c0]!, lattice[r0 + c1]!, sx), lerp(lattice[r1 + c0]!, lattice[r1 + c1]!, sx), sy)
      }
    }
  }
  return out
}

const tone = (rng: Rng, palette: readonly RGB[], spread: number): RGB => {
  const c = rng.pick(palette)
  const k = 1 + rng.range(-spread, spread)
  return [c[0] * k, c[1] * k, c[2] * k]
}

// Colores en sRGB 0–1.
const STONES: readonly RGB[] = [
  [0.53, 0.5, 0.45], [0.44, 0.42, 0.39], [0.62, 0.57, 0.49], [0.35, 0.345, 0.335], [0.68, 0.64, 0.57],
  [0.5, 0.43, 0.35], [0.4, 0.41, 0.39], [0.58, 0.49, 0.39], [0.74, 0.71, 0.65],
]
const SANDS: readonly RGB[] = [[0.76, 0.68, 0.55], [0.82, 0.75, 0.62], [0.69, 0.59, 0.45], [0.88, 0.83, 0.73], [0.6, 0.5, 0.38], [0.73, 0.66, 0.55]]
const FIBRES: readonly RGB[] = [[0.255, 0.19, 0.138], [0.205, 0.152, 0.112], [0.315, 0.238, 0.172], [0.165, 0.123, 0.093], [0.375, 0.295, 0.215]]
const EARTHS: readonly RGB[] = [[0.25, 0.2, 0.158], [0.21, 0.166, 0.131], [0.295, 0.236, 0.186], [0.182, 0.146, 0.118], [0.27, 0.21, 0.16]]

function bakeGravel(t: Tile, rng: Rng): void {
  t.fill([0.2, 0.17, 0.135], 0.8)
  for (let i = 0; i < 900; i++) t.lump(rng.range(3, 7), rng.range(3, 7), rng.range(0, 0.12), 0.1, 2, tone(rng, STONES, 0.25), 0.5, 0.12)
  for (let i = 0; i < 330; i++) {
    const r = rng.range(15, 33) * (rng.next() < 0.2 ? 1.25 : 1)
    t.lump(r, r * rng.range(0.62, 0.95), rng.range(0.02, 0.62), 0.38, rng.range(2.2, 3.4), tone(rng, STONES, 0.16), 0.5, 0.09)
  }
}

function bakeSand(t: Tile, rng: Rng): void {
  t.fill([0.62, 0.54, 0.42], 0.35)
  for (let i = 0; i < 15000; i++) {
    const r = rng.range(1.4, 3.6)
    t.lump(r, r * rng.range(0.7, 1), rng.range(0, 0.16), 0.08, 2.2, tone(rng, SANDS, 0.13), 0.3, 0.08)
  }
}

function bakeOrganic(t: Tile, rng: Rng): void {
  t.fill([0.13, 0.095, 0.07], 1)
  for (let i = 0; i < 1300; i++) {
    const r = rng.range(2.5, 7)
    t.lump(r, r * rng.range(0.5, 1), rng.range(0, 0.25), 0.12, 2, tone(rng, FIBRES, 0.3), 0.9, 0.2)
  }
  for (let i = 0; i < 130; i++) {
    const r = rng.range(11, 30)
    t.lump(r, r * rng.range(0.2, 0.42), rng.range(0.1, 0.42), 0.1, 4, tone(rng, FIBRES, 0.25), 1, 0.12)
  }
  for (let i = 0; i < 1500; i++) t.strand(rng.range(20, 90), rng.range(0.7, 1.7), rng.range(0.15, 0.6), tone(rng, FIBRES, 0.35), 0.035)
}

function bakeSoil(t: Tile, rng: Rng): void {
  t.fill([0.155, 0.112, 0.082], 1)
  for (let i = 0; i < 5200; i++) {
    const r = rng.range(1.8, 5)
    t.lump(r, r * rng.range(0.65, 1), rng.range(0, 0.3), 0.09, 2, tone(rng, EARTHS, 0.28), 0.9, 0.2)
  }
  for (let i = 0; i < 620; i++) {
    const r = rng.range(6, 14)
    t.lump(r, r * rng.range(0.65, 1), rng.range(0.05, 0.42), 0.2, 2, tone(rng, EARTHS, 0.22), 1.1, 0.2)
  }
  for (let i = 0; i < 46; i++) {
    const r = rng.range(15, 25)
    t.lump(r, r * rng.range(0.7, 1), rng.range(0.15, 0.45), 0.36, 2, tone(rng, EARTHS, 0.18), 1.2, 0.2)
  }
  for (let i = 0; i < 120; i++) t.strand(rng.range(20, 70), rng.range(0.7, 1.4), rng.range(0.35, 0.7), tone(rng, FIBRES, 0.3), 0.05)
  // Granos minerales sueltos.
  for (let i = 0; i < 70; i++) {
    const r = rng.range(1.5, 4)
    t.lump(r, r * 0.8, rng.range(0.45, 0.7), 0.1, 2.4, tone(rng, STONES, 0.2), 0.3, 0.1)
  }
}

/** Desenfoque de caja separable y periódico, para derivar la oclusión del propio relieve. */
function boxBlur(src: Float32Array, radius: number): Float32Array {
  const pass = (input: Float32Array, stride: number, lineStride: number) => {
    const out = new Float32Array(input.length)
    const n = radius * 2 + 1
    for (let line = 0; line < SIZE; line++) {
      const o = line * lineStride
      let sum = 0
      for (let i = -radius; i <= radius; i++) sum += input[o + (i & MASK) * stride]!
      for (let i = 0; i < SIZE; i++) {
        out[o + i * stride] = sum / n
        sum += input[o + ((i + radius + 1) & MASK) * stride]! - input[o + ((i - radius) & MASK) * stride]!
      }
    }
    return out
  }
  return pass(pass(src, 1, SIZE), SIZE, 1)
}

const BUMP: Record<SubstrateMaterial, number> = { gravel: 20, sand: 9, organic: 14, soil: 17 }
const ROUGHNESS: Record<SubstrateMaterial, number> = { gravel: 0.72, sand: 0.88, organic: 0.95, soil: 0.97 }
const BAKERS: Record<SubstrateMaterial, (t: Tile, rng: Rng) => void> = { gravel: bakeGravel, sand: bakeSand, organic: bakeOrganic, soil: bakeSoil }

export interface GroundPixels { albedo: Uint8Array<ArrayBuffer>; surface: Uint8Array<ArrayBuffer> }

/** Casi un segundo de cálculo: se llama desde un worker siempre que se puede. */
export function bakeGround(): GroundPixels {
  const area = SIZE * SIZE
  const albedo = new Uint8Array(area * 4 * 4)
  const surface = new Uint8Array(area * 4 * 4)
  for (const material of Object.keys(GROUND_LAYERS) as SubstrateMaterial[]) {
    const rng = createRng(9173 + GROUND_LAYERS[material] * 101)
    const tile = new Tile(rng, tileableGrain(rng))
    BAKERS[material](tile, rng)
    const h = tile.height
    const wide = boxBlur(h, material === 'gravel' ? 12 : 6)
    const o = GROUND_LAYERS[material] * area * 4
    const bump = BUMP[material]
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const i = y * SIZE + x
        const dx = (h[y * SIZE + ((x + 1) & MASK)]! - h[y * SIZE + ((x - 1) & MASK)]!) * bump * 0.5
        const dy = (h[((y + 1) & MASK) * SIZE + x]! - h[((y - 1) & MASK) * SIZE + x]!) * bump * 0.5
        const len = Math.sqrt(dx * dx + dy * dy + 1)
        const ao = clamp(1 + (h[i]! - wide[i]!) * 2.4, 0.18, 1)
        const k = o + i * 4
        const shade = lerp(0.62, 1, ao) * 255
        albedo[k] = clamp(tile.color[i * 3]! * shade, 0, 255)
        albedo[k + 1] = clamp(tile.color[i * 3 + 1]! * shade, 0, 255)
        albedo[k + 2] = clamp(tile.color[i * 3 + 2]! * shade, 0, 255)
        albedo[k + 3] = clamp01(h[i]!) * 255
        surface[k] = (-dx / len) * 127.5 + 127.5
        surface[k + 1] = (-dy / len) * 127.5 + 127.5
        surface[k + 2] = ROUGHNESS[material] * 255
        surface[k + 3] = ao * 255
      }
    }
  }
  return { albedo, surface }
}
