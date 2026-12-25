import { BufferAttribute, BufferGeometry, Color, IcosahedronGeometry, InstancedMesh, Matrix4, type MeshStandardMaterial, Quaternion, TubeGeometry, Vector3, CatmullRomCurve3 } from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { fbm2, valueNoise2 } from '@/core/math'
import { createRng, hash32, type Rng } from '@/core/rng'
import { biomeOf } from '@/domain/biomes'
import { CONTAINERS, isInside } from '@/domain/containers'
import type { DioramaDesign } from '@/domain/types'
import { detail } from '../shared/detail'
import { smoothSurface, surfaceNormalAt, type GroundDesign } from './terrainGeometry'

export interface PondZone { x: number; z: number; radius: number }

/** Piedrecilla o terrón: icosaedro deformado con ruido, nunca un sólido reconocible. */
function lumpGeometry(detail: number, seed: number, roughness: number, flatten: number): BufferGeometry {
  const source = new IcosahedronGeometry(1, detail)
  source.deleteAttribute('uv')
  source.deleteAttribute('normal')
  const g = mergeVertices(source, 1e-4)
  source.dispose()
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    const z = p.getZ(i)
    const k = 1 + roughness * (fbm2(x * 1.3 + z * 0.7, y * 1.3 - z * 0.9, seed, 2) + 0.5 * valueNoise2(x * 3.1 - y, z * 3.1 + y, seed + 5))
    p.setXYZ(i, x * k, y * k * flatten, z * k * 0.82)
  }
  g.computeVertexNormals()
  return g
}

/** Hoja seca: limbo apuntado, plegado por el nervio y abarquillado. */
function leafGeometry(): BufferGeometry {
  const rows = 9
  const across = 4
  const position: number[] = []
  const index: number[] = []
  for (let r = 0; r <= rows; r++) {
    const t = r / rows
    const width = 0.23 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.8)), 0.85) + 0.008
    for (let c = 0; c <= across; c++) {
      const s = (c / across) * 2 - 1
      const wave = 0.02 * Math.sin(t * 19 + s * 2)
      position.push(s * width + 0.05 * Math.sin(t * 2.6), 0.03 + 0.13 * s * s + 0.16 * (t - 0.45) * (t - 0.45) * 2.2 + wave * Math.abs(s), t - 0.5)
      if (r < rows && c < across) {
        const k = r * (across + 1) + c
        index.push(k, k + across + 1, k + 1, k + 1, k + across + 1, k + across + 2)
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(Float32Array.from(position), 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

function twigGeometry(): BufferGeometry {
  const curve = new CatmullRomCurve3([
    new Vector3(-0.5, 0.01, 0), new Vector3(-0.2, 0.045, 0.05), new Vector3(0.08, 0.02, 0.015), new Vector3(0.5, 0.05, -0.07),
  ])
  const g = new TubeGeometry(curve, 7, 0.026, 5)
  g.deleteAttribute('uv')
  // Se afina hacia la punta y tiene algún nudo.
  const p = g.getAttribute('position')
  const axis = new Vector3()
  const point = new Vector3()
  for (let ring = 0; ring <= 7; ring++) {
    curve.getPointAt(ring / 7, axis)
    const k = 1.15 - 0.75 * (ring / 7) + (ring === 2 || ring === 5 ? 0.3 : 0)
    for (let j = 0; j <= 5; j++) {
      const i = ring * 6 + j
      point.fromBufferAttribute(p, i).sub(axis).multiplyScalar(k).add(axis)
      p.setXYZ(i, point.x, point.y, point.z)
    }
  }
  g.computeVertexNormals()
  return g
}

interface Scatter {
  geometry: BufferGeometry
  count: number
  size: readonly [number, number]
  /** Sesgo hacia tamaños pequeños. */
  bias: number
  palette: readonly string[]
  spread: number
  sink: number
  tilt: number
  castShadow: boolean
  /** Grosor respecto al del modelo. */
  slender?: number
  /** Distribución: rechaza un punto si devuelve false. */
  accept(rng: Rng, x: number, z: number, ponds: readonly PondZone[]): boolean
}

const pondDistance = (x: number, z: number, ponds: readonly PondZone[]) =>
  ponds.reduce((m, p) => Math.min(m, Math.hypot(x - p.x, z - p.z) / p.radius), Infinity)

export type DebrisKind = 'crumbs' | 'pebbles' | 'leaves' | 'twigs'
export type DebrisMaterials = Record<DebrisKind, MeshStandardMaterial>

/** Suelo sin bosque encima: arena arriba, o un bioma seco. No caen hojas anchas ni ramas. */
export const isBarren = (design: Pick<DioramaDesign, 'substrate' | 'biome'>): boolean =>
  design.substrate.at(-1)?.material === 'sand' || !biomeOf(design).mossy

/** Lo que cambia en un suelo sin bosque: ni una hoja, cuatro palitos descoloridos y más piedra, de más tamaños. */
const BARREN: Partial<Record<DebrisKind, Partial<Scatter>>> = {
  crumbs: { palette: ['#a08a68', '#8d785a', '#b39c78', '#7c6a50'] },
  pebbles: { count: 150, size: [0.01, 0.085], bias: 2.8, palette: ['#8a7c68', '#776a58', '#a08e74', '#6a6156', '#94806a', '#b3a288', '#5f5850'] },
  leaves: { count: 0 },
  twigs: { count: 10, size: [0.08, 0.26], slender: 0.6, palette: ['#a48c6c', '#b59d7c', '#8f785b', '#c2ad8e'] },
}

export function recipes(barren: boolean): Record<DebrisKind, Scatter> {
  const all: Record<DebrisKind, Scatter> = {
    crumbs: {
      geometry: lumpGeometry(1, 31, 0.42, 0.8), count: 680, size: [0.007, 0.026], bias: 2.6,
      palette: ['#38291f', '#443326', '#2d221a', '#4d3b2c', '#3b2c20'], spread: 0.25, sink: 0.35, tilt: 1.4, castShadow: false,
      accept: (rng, x, z, ponds) => pondDistance(x, z, ponds) > 0.95 && fbm2(x * 2.2, z * 2.2, 611, 2) * 0.9 + 0.55 > rng.next(),
    },
    pebbles: {
      geometry: lumpGeometry(2, 77, 0.3, 0.68), count: 100, size: [0.014, 0.058], bias: 2.2,
      palette: ['#686259', '#5a554d', '#776f63', '#484541', '#6c5d4b', '#827a6e', '#524c44'], spread: 0.14, sink: 0.3, tilt: 0.5, castShadow: true,
      // Se concentran en corros y alrededor de las charcas, donde el agua lava los finos.
      accept: (rng, x, z, ponds) => {
        const d = pondDistance(x, z, ponds)
        return (d > 0.75 && d < 1.45 ? 0.85 : 0.12 + 0.6 * Math.max(0, fbm2(x * 1.7 + 9, z * 1.7, 207, 2) - 0.1)) > rng.next()
      },
    },
    leaves: {
      geometry: leafGeometry(), count: 78, size: [0.07, 0.2], bias: 1.5,
      palette: ['#4a3826', '#59442f', '#3a2c1f', '#665036', '#33271d', '#523f2b'], spread: 0.2, sink: -0.02, tilt: 0.32, castShadow: true,
      accept: (rng, x, z, ponds) => pondDistance(x, z, ponds) > 1.12 && fbm2(x * 1.4 - 4, z * 1.4, 919, 2) + 0.5 > rng.next(),
    },
    twigs: {
      geometry: twigGeometry(), count: 54, size: [0.1, 0.42], bias: 1.8,
      palette: ['#40332a', '#4e4035', '#32281f', '#594a3b'], spread: 0.2, sink: 0, tilt: 0.16, castShadow: true,
      accept: (_, x, z, ponds) => pondDistance(x, z, ponds) > 1.02,
    },
  }
  if (barren) for (const kind of Object.keys(BARREN) as DebrisKind[]) Object.assign(all[kind], BARREN[kind])
  return all
}

const UP = new Vector3(0, 1, 0)

/** Menudencias del suelo en cuatro InstancedMesh. Sus geometrías se liberan con `disposeDebris`. */
export function buildDebris(design: GroundDesign, seed: number, ponds: readonly PondZone[], materials: DebrisMaterials, barren: boolean): InstancedMesh[] {
  const spec = CONTAINERS[design.container]
  const hx = spec.footprint.shape === 'rect' ? spec.footprint.halfX : spec.footprint.radius
  const hz = spec.footprint.shape === 'rect' ? spec.footprint.halfZ : spec.footprint.radius
  const matrix = new Matrix4()
  const position = new Vector3()
  const normal = new Vector3()
  const align = new Quaternion()
  const spin = new Quaternion()
  const tilt = new Quaternion()
  const axis = new Vector3()
  const scale = new Vector3()
  const color = new Color()
  return (Object.entries(recipes(barren)) as [DebrisKind, Scatter][]).map(([kind, r], order) => {
    // Las migas de tierra son lo más numeroso y lo que menos se echa en falta.
    if (detail.light && kind === 'crumbs') r.count = 0
    const rng = createRng(hash32(seed, 5501 + order))
    const mesh = new InstancedMesh(r.geometry, materials[kind], r.count)
    let n = 0
    for (let tries = 0; n < r.count && tries < r.count * 14; tries++) {
      const x = rng.range(-hx, hx)
      const z = rng.range(-hz, hz)
      const size = r.size[0] + (r.size[1] - r.size[0]) * Math.pow(rng.next(), r.bias)
      const y = smoothSurface(design, x, z)
      if (!isInside(design.container, x, y, z, 0.03 + size * 0.55) || !r.accept(rng, x, z, ponds)) continue
      surfaceNormalAt(design, x, z, normal)
      align.setFromUnitVectors(UP, normal)
      spin.setFromAxisAngle(UP, rng.next() * Math.PI * 2)
      axis.set(rng.range(-1, 1), 0, rng.range(-1, 1)).normalize()
      tilt.setFromAxisAngle(axis, rng.range(-r.tilt, r.tilt))
      position.set(x, y + 0.006 - size * r.sink, z)
      scale.set(size * rng.range(0.8, 1.2), size * rng.range(0.75, 1.15) * (r.slender ?? 1), size * (r.slender ?? 1))
      matrix.compose(position, align.multiply(spin).multiply(tilt), scale)
      mesh.setMatrixAt(n, matrix)
      mesh.setColorAt(n, color.set(rng.pick(r.palette)).multiplyScalar(1 + rng.range(-r.spread, r.spread)))
      n++
    }
    mesh.count = n
    mesh.castShadow = r.castShadow
    mesh.receiveShadow = true
    mesh.raycast = () => undefined
    mesh.name = `terrain-${kind}`
    mesh.computeBoundingSphere()
    return mesh
  })
}

export function disposeDebris(meshes: readonly InstancedMesh[]): void {
  for (const m of meshes) {
    m.geometry.dispose()
    m.dispose()
  }
}
