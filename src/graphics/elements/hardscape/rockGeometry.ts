import { BufferAttribute, BufferGeometry, IcosahedronGeometry, Vector3 } from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { clamp01, lerp, smoothstep } from '@/core/math'
import { createRng } from '@/core/rng'
import type { RockVariant } from '@/domain/types'
import { fbm3, noise3, ridge } from './noise'

interface RockShape {
  dims: [number, number, number]
  detail: number
  planes: number
  /** Exponente de la unión entre caras: alto = aristas vivas. */
  sharp: number
  strata: number
  layers: number
  rough: number
}

const SHAPES: Record<RockVariant, RockShape> = {
  boulder: { dims: [0.44, 0.34, 0.38], detail: 21, planes: 17, sharp: 15, strata: 0.045, layers: 9, rough: 0.075 },
  slab: { dims: [0.56, 0.17, 0.4], detail: 23, planes: 15, sharp: 22, strata: 0.1, layers: 26, rough: 0.05 },
  pebbles: { dims: [0.056, 0.036, 0.048], detail: 3, planes: 14, sharp: 4.2, strata: 0, layers: 1, rough: 0.05 },
}

function unitSphere(detail: number): BufferGeometry {
  const ico = new IcosahedronGeometry(1, detail)
  ico.deleteAttribute('normal')
  ico.deleteAttribute('uv')
  const welded = mergeVertices(ico, 1e-4)
  ico.dispose()
  return welded
}

/**
 * Roca: politopo de planos aleatorios con aristas suavizadas, bancos de estratificación, grietas y
 * erosión fractal. aRock = (cavidad 0–1, tono mineral, estratificación).
 */
export function rockGeometry(variant: RockVariant, seed: number): BufferGeometry {
  const s = SHAPES[variant]
  const rng = createRng(seed)
  const n3 = seed % 65521
  const planes: { n: Vector3; h: number }[] = []
  for (let i = 0; i < s.planes; i++) {
    // Direcciones repartidas en espiral con perturbación: evita caras gigantes o esquinas degeneradas.
    const y = 1 - (2 * (i + 0.5)) / s.planes
    const a = i * 2.39996 + rng.range(-0.5, 0.5)
    const r = Math.sqrt(1 - y * y)
    const n = new Vector3(Math.cos(a) * r + rng.range(-0.3, 0.3), y + rng.range(-0.3, 0.3), Math.sin(a) * r + rng.range(-0.3, 0.3)).normalize()
    planes.push({ n, h: rng.range(0.7, 1) })
  }
  const bed = new Vector3(rng.range(-0.3, 0.3), 1, rng.range(-0.3, 0.3)).normalize()
  const stretch = [rng.range(0.88, 1.14), rng.range(0.86, 1.12), rng.range(0.88, 1.14)]
  const layerTone = Array.from({ length: 64 }, () => rng.next())
  const g = unitSphere(s.detail)
  const pos = g.getAttribute('position') as BufferAttribute
  const attr = new Float32Array(pos.count * 3)
  const tint = rng.next()
  const d = new Vector3()
  const p = new Vector3()
  for (let i = 0; i < pos.count; i++) {
    d.fromBufferAttribute(pos, i).normalize()
    let sum = 0
    for (const { n, h } of planes) {
      const k = d.dot(n)
      if (k > 0) sum += Math.pow(k / h, s.sharp)
    }
    let r = Math.pow(sum, -1 / s.sharp)
    p.copy(d).multiplyScalar(r)
    const big = fbm3(p.x * 1.7, p.y * 1.7, p.z * 1.7, n3, 3)
    const small = fbm3(p.x * 6.1, p.y * 6.1, p.z * 6.1, n3 + 7, 4)
    const layer = (p.dot(bed) * 0.5 + 0.5) * s.layers + big * 0.9
    const li = Math.floor(layer)
    const lf = layer - li
    const step = lerp(layerTone[((li % 64) + 64) % 64]!, layerTone[(((li + 1) % 64) + 64) % 64]!, smoothstep(0.72, 1, lf))
    const joint = s.strata > 0 ? Math.exp(-Math.pow((lf - 0.88) / 0.1, 2)) : 0
    const side = 1 - Math.abs(d.dot(bed)) ** 2
    const crack = ridge(noise3(p.x * 2.6, p.y * 1.4, p.z * 2.6, n3 + 31) * 3.2, 5) * smoothstep(-0.2, 0.4, noise3(p.x * 1.1, p.y * 1.1, p.z * 1.1, n3 + 32))
    r *= 1 + big * s.rough * 1.7 + small * s.rough + (step - 0.5) * s.strata * 2 * side - joint * s.strata * 0.55 * side - crack * 0.045
    pos.setXYZ(i, d.x * r * s.dims[0] * stretch[0]!, d.y * r * s.dims[1] * stretch[1]!, d.z * r * s.dims[2] * stretch[2]!)
    attr[i * 3] = clamp01(0.62 + small * 0.75 - joint * 0.5 * side - crack * 0.6)
    attr[i * 3 + 1] = tint
    attr[i * 3 + 2] = lerp(0.5, step, side)
  }
  g.setAttribute('aRock', new BufferAttribute(attr, 3))
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}

export interface PebblePlacement {
  x: number
  z: number
  yaw: number
  tilt: number
  scale: number
  shape: number
}

export const PEBBLE_RADIUS = 0.4
export const PEBBLE_SHAPES = 5

/** Reparto de cantos: pocos grandes, muchos pequeños, más densos en el centro. */
export function pebbleLayout(seed: number): PebblePlacement[] {
  const rng = createRng(seed)
  const stones: PebblePlacement[] = []
  for (let i = 0; i < 230 && stones.length < 52; i++) {
    const big = stones.length < 5
    const scale = big ? rng.range(1.15, 1.75) : 0.22 + 0.95 * Math.pow(rng.next(), 2.4)
    const r = PEBBLE_RADIUS * Math.pow(rng.next(), 0.72)
    const a = rng.range(0, Math.PI * 2)
    const x = Math.cos(a) * r, z = Math.sin(a) * r
    if (stones.some((o) => Math.hypot(o.x - x, o.z - z) < (o.scale + scale) * 0.043)) continue
    stones.push({ x, z, yaw: rng.range(0, 6.283), tilt: rng.range(-0.3, 0.3), scale, shape: rng.int(0, PEBBLE_SHAPES - 1) })
  }
  return stones
}

/** Une los cantos en una malla, cada uno asentado en el terreno. `heightAt` recibe coordenadas locales y da null fuera del cristal. */
export function pebblesGeometry(seed: number, shapes: BufferGeometry[], heightAt: (x: number, z: number, radius: number) => number | null): BufferGeometry {
  const stones = pebbleLayout(seed).flatMap((s) => {
    const y = heightAt(s.x, s.z, s.scale * 0.055)
    return y === null ? [] : [{ ...s, y }]
  })
  const total = (name: 'position' | 'index') => stones.reduce((n, s) => n + (name === 'index' ? shapes[s.shape]!.index!.count : shapes[s.shape]!.getAttribute('position').count), 0)
  const position = new Float32Array(total('position') * 3)
  const normal = new Float32Array(position.length)
  const rock = new Float32Array(position.length)
  const index = new Uint32Array(total('index'))
  let vo = 0
  let io = 0
  stones.forEach((s, n) => {
    const src = shapes[s.shape]!
    const sp = src.getAttribute('position'), sn = src.getAttribute('normal'), sr = src.getAttribute('aRock')
    const c = Math.cos(s.yaw), k = Math.sin(s.yaw), ct = Math.cos(s.tilt), kt = Math.sin(s.tilt)
    const y0 = s.y + 0.012 * s.scale
    const tint = ((n * 0.618) % 1) * 0.999
    const turn = (x: number, y: number, z: number, out: Float32Array, o: number, dx: number, dy: number, dz: number, scale: number) => {
      const y1 = y * ct - z * kt, z1 = y * kt + z * ct
      out[o] = (x * c + z1 * k) * scale + dx
      out[o + 1] = y1 * scale + dy
      out[o + 2] = (z1 * c - x * k) * scale + dz
    }
    for (let i = 0; i < sp.count; i++) {
      const o = (vo + i) * 3
      turn(sp.getX(i), sp.getY(i), sp.getZ(i), position, o, s.x, y0, s.z, s.scale)
      turn(sn.getX(i), sn.getY(i), sn.getZ(i), normal, o, 0, 0, 0, 1)
      rock[o] = sr.getX(i)
      rock[o + 1] = tint
      rock[o + 2] = 2
    }
    const si = src.index!
    for (let i = 0; i < si.count; i++) index[io + i] = si.getX(i) + vo
    vo += sp.count
    io += si.count
  })
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(position, 3))
  g.setAttribute('normal', new BufferAttribute(normal, 3))
  g.setAttribute('aRock', new BufferAttribute(rock, 3))
  g.setIndex(new BufferAttribute(index, 1))
  g.computeBoundingSphere()
  return g
}
