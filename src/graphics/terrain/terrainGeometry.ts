import { BufferAttribute, BufferGeometry, Vector3 } from 'three'
import { clamp, fbm2, valueNoise2 } from '@/core/math'
import { CONTAINERS, interiorRadiusAt } from '@/domain/containers'
import { substrateThickness, surfaceHeight } from '@/domain/terrain'
import type { ContainerKind, DioramaDesign } from '@/domain/types'
import { detail } from '../shared/detail'

export type GroundDesign = Pick<DioramaDesign, 'container' | 'substrate' | 'terrain'>

/** Holgura entre el sustrato y la cara interior del cristal. */
export const WALL_GAP = 0.012
const WALL_ROWS = 18
const DETAIL_SEED = 4177

/** Superficie sin las aristas de la interpolación bilineal del relieve. */
export function smoothSurface(design: GroundDesign, x: number, z: number): number {
  const d = 0.035
  return surfaceHeight(design, x, z) * 0.36 + 0.16 * (
    surfaceHeight(design, x + d, z) + surfaceHeight(design, x - d, z) + surfaceHeight(design, x, z + d) + surfaceHeight(design, x, z - d))
}

/** Normal unitaria de la superficie del sustrato en (x, z). Reutiliza `out` si se indica. */
export function surfaceNormalAt(design: Pick<DioramaDesign, 'substrate' | 'terrain'>, x: number, z: number, out = new Vector3()): Vector3 {
  const e = 0.045
  return out.set(
    surfaceHeight(design, x - e, z) - surfaceHeight(design, x + e, z),
    2 * e,
    surfaceHeight(design, x, z - e) - surfaceHeight(design, x, z + e),
  ).normalize()
}

/** Terrones y surcos finos (dm); no dependen del relieve, por eso se guardan por recipiente. */
const crumbDetail = (x: number, z: number) =>
  0.014 * fbm2(x * 8.5, z * 8.5, DETAIL_SEED, 2) + 0.011 * Math.abs(valueNoise2(x * 19, z * 19, DETAIL_SEED + 9)) - 0.004

/** Distancia del eje a la pared, siguiendo la curva del recipiente a la cota real del suelo. */
function rimRadius(design: GroundDesign, dx: number, dz: number): number {
  let r = interiorRadiusAt(design.container, 0.5)
  for (let i = 0; i < 7; i++) r = interiorRadiusAt(design.container, clamp(smoothSurface(design, dx * r, dz * r), 0, CONTAINERS[design.container].height * 0.9))
  return r - WALL_GAP
}

interface RimPoint { x: number; z: number; y: number; nx: number; nz: number; u: number }

interface TopLayout {
  count: number
  index: Uint32Array
  /** Terrones finos sobre el relieve. */
  crumbs: Float32Array
}

const layouts = new Map<string, TopLayout>()

/** Divisiones de la cara superior: de revolución o rectangular. */
const grid = () => (detail.light ? { RINGS: 42, SECTORS: 112, BOX_X: 76, BOX_Z: 44 } : { RINGS: 84, SECTORS: 224, BOX_X: 150, BOX_Z: 88 })

function topLayout(kind: ContainerKind): TopLayout {
  const key = `${kind}${detail.light ? ' ligero' : ''}`
  const cached = layouts.get(key)
  if (cached) return cached
  const f = CONTAINERS[kind].footprint
  const index: number[] = []
  const { RINGS, SECTORS, BOX_X, BOX_Z } = grid()
  let crumbs: Float32Array
  if (f.shape === 'rect') {
    crumbs = new Float32Array((BOX_X + 1) * (BOX_Z + 1))
    for (let j = 0; j <= BOX_Z; j++) {
      for (let i = 0; i <= BOX_X; i++) {
        const k = j * (BOX_X + 1) + i
        crumbs[k] = crumbDetail((i / BOX_X - 0.5) * 2 * f.halfX, (j / BOX_Z - 0.5) * 2 * f.halfZ)
        if (i < BOX_X && j < BOX_Z) index.push(k, k + BOX_X + 1, k + 1, k + 1, k + BOX_X + 1, k + BOX_X + 2)
      }
    }
  } else {
    crumbs = new Float32Array(1 + RINGS * SECTORS)
    for (let r = 1; r <= RINGS; r++) {
      for (let s = 0; s < SECTORS; s++) {
        const a = (s / SECTORS) * Math.PI * 2
        const radius = (r / RINGS) * f.radius
        const k = 1 + (r - 1) * SECTORS + s
        const k1 = 1 + (r - 1) * SECTORS + ((s + 1) % SECTORS)
        crumbs[k] = crumbDetail(Math.sin(a) * radius, Math.cos(a) * radius)
        if (r === 1) index.push(0, k, k1)
        else index.push(k, k1, k - SECTORS, k1, k1 - SECTORS, k - SECTORS)
      }
    }
  }
  const layout = { count: crumbs.length, index: Uint32Array.from(index), crumbs }
  layouts.set(key, layout)
  return layout
}

export interface TerrainGeometry {
  top: BufferGeometry
  wall: BufferGeometry
}

/** Equivale a computeVertexNormals, sobre los arrays: se llama en cada trazo de modelado y aquel costaba diez veces más. */
function vertexNormals(p: Float32Array, index: Uint32Array): Float32Array<ArrayBuffer> {
  const n = new Float32Array(p.length)
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t]! * 3
    const b = index[t + 1]! * 3
    const c = index[t + 2]! * 3
    const ux = p[c]! - p[b]!
    const uy = p[c + 1]! - p[b + 1]!
    const uz = p[c + 2]! - p[b + 2]!
    const vx = p[a]! - p[b]!
    const vy = p[a + 1]! - p[b + 1]!
    const vz = p[a + 2]! - p[b + 2]!
    const nx = uy * vz - uz * vy
    const ny = uz * vx - ux * vz
    const nz = ux * vy - uy * vx
    n[a]! += nx
    n[a + 1]! += ny
    n[a + 2]! += nz
    n[b]! += nx
    n[b + 1]! += ny
    n[b + 2]! += nz
    n[c]! += nx
    n[c + 1]! += ny
    n[c + 2]! += nz
  }
  for (let i = 0; i < n.length; i += 3) {
    const len = Math.sqrt(n[i]! * n[i]! + n[i + 1]! * n[i + 1]! + n[i + 2]! * n[i + 2]!) || 1
    n[i]! /= len
    n[i + 1]! /= len
    n[i + 2]! /= len
  }
  return n
}

/** Construye el sólido del sustrato: cara superior con relieve fino y pared con la columna de capas. */
export function buildTerrainGeometry(source: GroundDesign): TerrainGeometry {
  // Una sola capa equivalente: la cota es la misma y ahorra sumar grosores en ~180 000 consultas.
  const design: GroundDesign = { ...source, substrate: [{ material: 'soil', thickness: substrateThickness(source.substrate) }] }
  const kind = design.container
  const f = CONTAINERS[kind].footprint
  const layout = topLayout(kind)
  const { RINGS, SECTORS, BOX_X, BOX_Z } = grid()
  const position = new Float32Array(layout.count * 3)
  const occlusion = new Float32Array(layout.count)
  const rim: RimPoint[] = []

  const put = (k: number, x: number, z: number) => {
    const y = smoothSurface(design, x, z)
    position[k * 3] = x
    position[k * 3 + 1] = Math.max(0.02, y + layout.crumbs[k]!)
    position[k * 3 + 2] = z
    const w = 0.17
    const around = (surfaceHeight(design, x + w, z) + surfaceHeight(design, x - w, z) + surfaceHeight(design, x, z + w) + surfaceHeight(design, x, z - w)) / 4
    occlusion[k] = 1 - clamp((around - y) * 7, -0.06, 0.5)
  }
  const edge = (k: number, nx: number, nz: number, u: number) =>
    rim.push({ x: position[k * 3]!, y: position[k * 3 + 1]!, z: position[k * 3 + 2]!, nx, nz, u })

  if (f.shape === 'rect') {
    const hx = f.halfX - WALL_GAP
    const hz = f.halfZ - WALL_GAP
    const at = (i: number, j: number) => j * (BOX_X + 1) + i
    for (let j = 0; j <= BOX_Z; j++) for (let i = 0; i <= BOX_X; i++) put(at(i, j), (i / BOX_X - 0.5) * 2 * hx, (j / BOX_Z - 0.5) * 2 * hz)
    // Recorrido antihorario visto desde arriba; cada lado duplica sus esquinas para tener arista viva.
    for (let i = 0; i <= BOX_X; i++) edge(at(i, BOX_Z), 0, 1, position[at(i, BOX_Z) * 3]!)
    for (let j = BOX_Z; j >= 0; j--) edge(at(BOX_X, j), 1, 0, hx + hz - position[at(BOX_X, j) * 3 + 2]!)
    for (let i = BOX_X; i >= 0; i--) edge(at(i, 0), 0, -1, 2 * (hx + hz) + 0.4 - position[at(i, 0) * 3]!)
    for (let j = 0; j <= BOX_Z; j++) edge(at(0, j), -1, 0, 3 * (hx + hz) + 0.9 + position[at(0, j) * 3 + 2]!)
  } else {
    put(0, 0, 0)
    const tiles = Math.round(Math.PI * 2 * f.radius)
    for (let s = 0; s < SECTORS; s++) {
      const a = (s / SECTORS) * Math.PI * 2
      const dx = Math.sin(a)
      const dz = Math.cos(a)
      const radius = kind === 'sphere' ? rimRadius(design, dx, dz) : f.radius - WALL_GAP
      for (let r = 1; r <= RINGS; r++) put(1 + (r - 1) * SECTORS + s, dx * radius * (r / RINGS), dz * radius * (r / RINGS))
    }
    for (let s = 0; s <= SECTORS; s++) {
      const a = (s / SECTORS) * Math.PI * 2
      edge(1 + (RINGS - 1) * SECTORS + (s % SECTORS), Math.sin(a), Math.cos(a), (s / SECTORS) * tiles)
    }
  }

  const top = new BufferGeometry()
  top.setAttribute('position', new BufferAttribute(position, 3))
  top.setAttribute('aOcclusion', new BufferAttribute(occlusion, 1))
  top.setIndex(new BufferAttribute(layout.index, 1))
  top.setAttribute('normal', new BufferAttribute(vertexNormals(position, layout.index), 3))
  top.computeBoundingBox()
  top.computeBoundingSphere()
  return { top, wall: buildWall(kind, rim) }
}

function buildWall(kind: ContainerKind, rim: readonly RimPoint[]): BufferGeometry {
  const round = CONTAINERS[kind].footprint.shape === 'circle'
  const cols = rim.length
  const rows = WALL_ROWS + 1
  const position = new Float32Array((cols * rows + 1) * 3)
  const normal = new Float32Array((cols * rows + 1) * 3)
  const column = new Float32Array((cols * rows + 1) * 3)
  const index: number[] = []
  for (let c = 0; c < cols; c++) {
    const p = rim[c]!
    for (let r = 0; r < rows; r++) {
      const k = c * rows + r
      const y = (r / WALL_ROWS) * p.y
      let x = p.x
      let z = p.z
      let slope = 0
      if (round && r < WALL_ROWS) {
        const radius = interiorRadiusAt(kind, y) - WALL_GAP
        x = p.nx * radius
        z = p.nz * radius
        slope = (interiorRadiusAt(kind, y + 0.02) - interiorRadiusAt(kind, Math.max(0, y - 0.02))) / (y < 0.02 ? 0.02 + y : 0.04)
      }
      const len = Math.hypot(1, slope)
      position.set([x, y, z], k * 3)
      normal.set([p.nx / len, -slope / len, p.nz / len], k * 3)
      column.set([p.u, y, p.y], k * 3)
      if (r === WALL_ROWS || c === cols - 1) continue
      const next = rim[c + 1]!
      if (next.nx !== p.nx && !round) continue
      if (next.nz !== p.nz && !round) continue
      index.push(k, k + rows, k + 1, k + 1, k + rows, k + rows + 1)
    }
  }
  // Fondo plano que cierra el sólido.
  const center = cols * rows
  normal.set([0, -1, 0], center * 3)
  for (let c = 0; c < cols - 1; c++) index.push(center, (c + 1) * rows, c * rows)
  const wall = new BufferGeometry()
  wall.setAttribute('position', new BufferAttribute(position, 3))
  wall.setAttribute('normal', new BufferAttribute(normal, 3))
  wall.setAttribute('aColumn', new BufferAttribute(column, 3))
  wall.setIndex(index)
  wall.computeBoundingSphere()
  return wall
}
