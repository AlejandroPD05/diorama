import { clamp, clamp01, fbm2 } from '@/core/math'
import { hash32 } from '@/core/rng'
import { type CalibrationFactors, NEUTRAL } from '@/domain/calibration'
import { airVolume, CONTAINERS, footprintHalfExtent, interiorRadiusAt } from '@/domain/containers'
import { SPECIES, type SpeciesSpec } from '@/domain/species'
import { reliefAt, substrateThickness, surfaceHeight } from '@/domain/terrain'
import { isPlant, type ContainerKind, type DioramaDesign } from '@/domain/types'
import {
  EDGE_RETURN_WIDTH, FERTILE_DENSITY, HEALTH_VARIATION, INITIAL_ORGANIC_VARIATION, MATERIALS, MAX_DRAW_FRACTION, MAX_SATURATION, MAX_SPREAD,
  MIN_ROOT_RADIUS, MIN_THICKNESS_FRACTION, OBSTACLES, POND_DEPTH, ROOT_RADIUS_FACTOR, WOOD_INITIAL_ORGANIC,
} from './params'
import { GRID_SIZE } from './types'

/** Geometría fija de una planta; lo dinámico (tamaño, salud) vive en EcoState. */
export interface PlantGeometry {
  id: string
  spec: SpeciesSpec
  scale: number
  /** Multiplicador individual de la velocidad de respuesta de la salud. */
  temperament: number
  x: number
  z: number
  /** Cota de la base (dm). */
  baseY: number
  /** Tramo [from, to) en rootCell/rootWeight. */
  rootFrom: number
  rootTo: number
  /** Tramo [from, to) en canopyCell/canopyDistance. */
  canopyFrom: number
  canopyTo: number
}

export interface PondGeometry {
  id: string
  area: number
  capacity: number
  cells: Int32Array
  /** Reparto del intercambio con el suelo; suma 1. */
  weights: Float64Array
}

/**
 * Todo lo derivado del diseño. Se guarda en caché por objeto de diseño (inmutable), de modo que nunca
 * contiene información del estado: las matrices `scratch` se reescriben enteras en cada paso.
 */
export interface Grid {
  cellSize: number
  cellArea: number
  /** Índices de las celdas activas. */
  active: Int32Array
  isActive: Uint8Array
  /** 1 en las celdas pegadas al cristal, cuyas esquinas pueden quedar fuera. */
  rim: Uint8Array
  x: Float64Array
  z: Float64Array
  surface: Float64Array
  capacity: Float64Array
  /** Correcciones del modelo para este terrario. */
  factors: CalibrationFactors
  /** Nutrientes y materia orgánica iniciales por celda. */
  initialNutrients: Float64Array
  initialOrganic: Float64Array
  /** Hojarasca leñosa por celda y día. */
  woodLitter: Float64Array
  /** Fracción de luz que dejan pasar rocas y maderas a ras de suelo. */
  objectTransmission: Float64Array
  /** Fracción de suelo expuesta al aire (sin roca ni agua encima). */
  exposed: Float64Array
  pondCover: Float64Array
  /** Reparto del agua que baja por el cristal y de la que gotea; cada uno suma 1. */
  edgeWeight: Float64Array
  rainWeight: Float64Array
  /** Tope de extracción por consumidor y paso, para que ninguna combinación agote la celda en negativo. */
  drawFraction: Float64Array
  /** Parejas de celdas vecinas y desnivel (superficie a − superficie b). */
  linkA: Int32Array
  linkB: Int32Array
  linkDrop: Float64Array
  plants: PlantGeometry[]
  rootCell: Int32Array
  rootWeight: Float64Array
  canopyCell: Int32Array
  canopyDistance: Float64Array
  /** Parejas de plantas cuyas copas pueden llegar a tocarse. */
  pairA: Int32Array
  pairB: Int32Array
  pairDistance: Float64Array
  /** Objetos que pueden dar sombra a una planta. */
  shades: { plant: number; distance: number; radius: number; top: number; opacity: number }[]
  ponds: PondGeometry[]
  /** Discos donde no puede asomar una seta: bajo una roca maciza o dentro del agua. */
  buried: { x: number; z: number; radius: number }[]
  glassArea: number
  airVolume: number
  drainageCapacity: number
  /** Planta del recipiente sin sustrato que retenga agua (dm²): ahí el agua libre queda al descubierto. */
  bareArea: number
  activeArea: number
  scratch: {
    opticalDepth: Float64Array
    cellPressure: Float64Array
    soilConductance: Float64Array
    rootConductance: Float64Array
    pondConductance: Float64Array
    top: Float64Array
    radius: Float64Array
    extinction: Float64Array
    shade: Float64Array
    crowding: Float64Array
    canopyLight: Float64Array
    bodies: Uint8Array
  }
}

const CELLS = GRID_SIZE * GRID_SIZE
const cache = new WeakMap<DioramaDesign, Grid>()

export function gridFor(design: DioramaDesign): Grid {
  let grid = cache.get(design)
  if (!grid) {
    grid = buildGrid(design)
    cache.set(design, grid)
  }
  return grid
}

/** Índice de la celda activa que contiene (x, z) o, si cae fuera, de la más cercana. */
export function cellAt(grid: Pick<Grid, 'cellSize' | 'active' | 'isActive' | 'x' | 'z'>, x: number, z: number): number {
  const half = (grid.cellSize * GRID_SIZE) / 2
  const ix = clamp(Math.floor((x + half) / grid.cellSize), 0, GRID_SIZE - 1)
  const iz = clamp(Math.floor((z + half) / grid.cellSize), 0, GRID_SIZE - 1)
  const direct = iz * GRID_SIZE + ix
  if (grid.isActive[direct]) return direct
  let best = grid.active[0]
  let bestDistance = Infinity
  for (const c of grid.active) {
    const d = (grid.x[c] - x) ** 2 + (grid.z[c] - z) ** 2
    if (d < bestDistance) {
      bestDistance = d
      best = c
    }
  }
  return best
}

/** Fracción de una celda cubierta por un disco, con borde suavizado. */
export function discCoverage(radius: number, distance: number, cellSize: number, cellArea: number): number {
  const edge = clamp01((radius - distance) / cellSize + 0.5)
  return edge * Math.min(1, (Math.PI * radius * radius) / cellArea)
}

export const maxCanopyRadius = (spec: SpeciesSpec, scale: number): number =>
  (spec.maxRadius + (spec.spreadRate > 0 ? MAX_SPREAD : 0)) * scale

/** Distancia a la pared a la cota de la superficie (dm); negativa fuera del recipiente. */
function wallDistance(kind: ContainerKind, x: number, z: number, y: number): number {
  const spec = CONTAINERS[kind]
  if (spec.footprint.shape === 'rect') return Math.min(spec.footprint.halfX - Math.abs(x), spec.footprint.halfZ - Math.abs(z))
  // Un sustrato exagerado no debe dejar el recipiente sin celdas: se acota la cota de lectura.
  return interiorRadiusAt(kind, Math.min(y, spec.height * 0.6)) - Math.hypot(x, z)
}

function glassSurface(kind: ContainerKind, fromY: number): number {
  const spec = CONTAINERS[kind]
  const start = Math.min(fromY, spec.height * 0.9)
  if (spec.footprint.shape === 'rect') {
    const { halfX, halfZ } = spec.footprint
    return 4 * (halfX + halfZ) * (spec.height - start) + 4 * halfX * halfZ
  }
  const steps = 32
  const dy = (spec.height - start) / steps
  let area = 0
  let previous = interiorRadiusAt(kind, start)
  for (let i = 1; i <= steps; i++) {
    const r = interiorRadiusAt(kind, start + i * dy)
    area += Math.PI * (r + previous) * Math.hypot(dy, r - previous)
    previous = r
  }
  return area + Math.PI * previous * previous
}

const normalize = (weights: Float64Array): void => {
  let sum = 0
  for (const w of weights) sum += w
  if (sum > 0) for (let i = 0; i < weights.length; i++) weights[i] /= sum
}

function buildGrid(design: DioramaDesign): Grid {
  const { container, substrate, elements } = design
  const cellSize = (2 * footprintHalfExtent(container)) / GRID_SIZE
  const cellArea = cellSize * cellSize
  const field = () => new Float64Array(CELLS)
  const x = field(), z = field(), surface = field(), capacity = field()
  const initialNutrients = field(), initialOrganic = field(), woodLitter = field()
  const objectTransmission = field().fill(1), exposed = field(), pondCover = field(), edgeWeight = field(), rainWeight = field()
  const isActive = new Uint8Array(CELLS)
  const rim = new Uint8Array(CELLS)
  const activeList: number[] = []

  const thickness = substrateThickness(substrate)
  const top = substrate[substrate.length - 1]
  let retention = 0, fertility = 0, organic = 0, drainage = 0
  for (const layer of substrate) {
    const m = MATERIALS[layer.material]
    retention += m.retention * layer.thickness
    fertility += m.fertility * layer.thickness
    organic += m.organic * layer.thickness
    drainage += m.drainage * layer.thickness
  }

  for (let iz = 0; iz < GRID_SIZE; iz++) {
    for (let ix = 0; ix < GRID_SIZE; ix++) {
      const c = iz * GRID_SIZE + ix
      x[c] = (ix + 0.5 - GRID_SIZE / 2) * cellSize
      z[c] = (iz + 0.5 - GRID_SIZE / 2) * cellSize
      surface[c] = surfaceHeight(design, x[c], z[c])
      const wall = wallDistance(container, x[c], z[c], surface[c])
      if (wall < 0) continue
      isActive[c] = 1
      activeList.push(c)
      rim[c] = wall < cellSize ? 1 : 0
      edgeWeight[c] = Math.exp(-wall / EDGE_RETURN_WIDTH)
      rainWeight[c] = 1
      if (!top) continue
      // El relieve se modela con el material superior: una loma añade ese material y una hondonada lo quita.
      const extra = Math.max(reliefAt(design.terrain, x[c], z[c]), -thickness * (1 - MIN_THICKNESS_FRACTION))
      const m = MATERIALS[top.material]
      const withRelief = (base: number, density: number) => Math.max(base * MIN_THICKNESS_FRACTION, base + extra * density) * cellArea
      capacity[c] = withRelief(retention, m.retention)
      initialNutrients[c] = withRelief(fertility, m.fertility)
      const patch = 1 + INITIAL_ORGANIC_VARIATION * fbm2(x[c] * 2.2 + 11, z[c] * 2.2 - 7, design.seed + 401, 2) * 1.6
      initialOrganic[c] = withRelief(organic, m.organic) * Math.max(0.2, patch)
    }
  }
  const active = Int32Array.from(activeList)
  const activeArea = active.length * cellArea
  normalize(edgeWeight)
  normalize(rainWeight)

  const ponds: PondGeometry[] = []
  for (const e of elements) {
    if (e.category === 'water') {
      const cells: number[] = []
      const weights: number[] = []
      for (const c of active) {
        const w = discCoverage(e.scale, Math.hypot(x[c] - e.x, z[c] - e.z), cellSize, cellArea)
        if (w <= 0) continue
        cells.push(c)
        weights.push(w)
        pondCover[c] = Math.min(1, pondCover[c] + w)
      }
      const area = Math.PI * e.scale * e.scale
      ponds.push({ id: e.id, area, capacity: area * POND_DEPTH, cells: Int32Array.from(cells), weights: Float64Array.from(weights) })
    }
  }

  for (const e of elements) {
    if (e.category !== 'rock' && e.category !== 'wood') continue
    const o = OBSTACLES[e.variant]
    const radius = o.radius * e.scale
    for (const c of active) {
      const w = discCoverage(radius, Math.hypot(x[c] - e.x, z[c] - e.z), cellSize, cellArea)
      if (w <= 0) continue
      objectTransmission[c] *= 1 - o.opacity * w
      if (e.category === 'wood') {
        woodLitter[c] += o.litter * cellArea * w
        if (top) initialOrganic[c] += WOOD_INITIAL_ORGANIC * cellArea * w
      }
    }
  }
  for (const c of active) exposed[c] = (0.3 + 0.7 * objectTransmission[c]) * (1 - pondCover[c])

  const buried: Grid['buried'] = []
  for (const e of elements) {
    if (e.category === 'water') buried.push({ x: e.x, z: e.z, radius: e.scale })
    else if (e.category === 'rock' && e.variant !== 'pebbles') buried.push({ x: e.x, z: e.z, radius: OBSTACLES[e.variant].radius * e.scale })
  }

  const linkA: number[] = [], linkB: number[] = [], linkDrop: number[] = []
  const link = (a: number, b: number) => {
    if (!isActive[a] || !isActive[b]) return
    linkA.push(a)
    linkB.push(b)
    linkDrop.push(surface[a] - surface[b])
  }
  for (let iz = 0; iz < GRID_SIZE; iz++) {
    for (let ix = 0; ix < GRID_SIZE; ix++) {
      const c = iz * GRID_SIZE + ix
      if (ix + 1 < GRID_SIZE) link(c, c + 1)
      if (iz + 1 < GRID_SIZE) link(c, c + GRID_SIZE)
    }
  }

  const plants: PlantGeometry[] = []
  const rootCell: number[] = [], rootWeight: number[] = [], canopyCell: number[] = [], canopyDistance: number[] = []
  const consumers = new Uint16Array(CELLS)
  const lookup = { active, isActive, x, z, cellSize }
  for (const e of elements) {
    if (!isPlant(e)) continue
    const spec = SPECIES[e.variant]
    const rootRadius = Math.max(MIN_ROOT_RADIUS, spec.maxRadius * e.scale * ROOT_RADIUS_FACTOR)
    const reach = maxCanopyRadius(spec, e.scale) + cellSize / 2
    const rootFrom = rootCell.length
    const canopyFrom = canopyCell.length
    let sum = 0
    for (const c of active) {
      const d = Math.hypot(x[c] - e.x, z[c] - e.z)
      if (d < rootRadius) {
        const w = 1 - 0.7 * (d / rootRadius)
        rootCell.push(c)
        rootWeight.push(w)
        sum += w
      }
      if (d < reach) {
        canopyCell.push(c)
        canopyDistance.push(d)
      }
    }
    if (rootCell.length === rootFrom) {
      rootCell.push(cellAt(lookup, e.x, e.z))
      rootWeight.push(1)
      sum = 1
    }
    for (let i = rootFrom; i < rootCell.length; i++) {
      rootWeight[i] /= sum
      consumers[rootCell[i]]++
    }
    plants.push({
      id: e.id, spec, scale: e.scale, temperament: 1 + HEALTH_VARIATION * (hash32(e.seed, 0x5a1d) / 2147483648 - 1), x: e.x, z: e.z, baseY: surfaceHeight(design, e.x, e.z) + e.yOffset,
      rootFrom, rootTo: rootCell.length, canopyFrom, canopyTo: canopyCell.length,
    })
  }
  for (const pond of ponds) {
    if (pond.cells.length === 0) {
      const element = elements.find((e) => e.id === pond.id)
      pond.cells = Int32Array.of(cellAt(lookup, element?.x ?? 0, element?.z ?? 0))
      pond.weights = Float64Array.of(1)
    }
    normalize(pond.weights)
  }
  const drawFraction = field()
  for (const c of active) drawFraction[c] = Math.min(MAX_DRAW_FRACTION, 0.5 / (consumers[c] + 1))

  const pairA: number[] = [], pairB: number[] = [], pairDistance: number[] = []
  const shades: Grid['shades'] = []
  plants.forEach((p, i) => {
    const reach = maxCanopyRadius(p.spec, p.scale)
    for (let j = i + 1; j < plants.length; j++) {
      const q = plants[j]
      const d = Math.hypot(p.x - q.x, p.z - q.z)
      if (d >= reach + maxCanopyRadius(q.spec, q.scale)) continue
      pairA.push(i)
      pairB.push(j)
      pairDistance.push(d)
    }
    for (const e of elements) {
      if (e.category !== 'rock' && e.category !== 'wood') continue
      const o = OBSTACLES[e.variant]
      const distance = Math.hypot(p.x - e.x, p.z - e.z)
      const radius = o.radius * e.scale
      if (distance >= reach + radius) continue
      shades.push({ plant: i, distance, radius, opacity: o.opacity, top: surfaceHeight(design, e.x, e.z) + e.yOffset + o.height * e.scale })
    }
  })

  let meanSurface = 0
  let bareArea = 0
  for (const c of active) {
    meanSurface += surface[c] / active.length
    if (capacity[c] <= 0) bareArea += cellArea
  }
  return {
    factors: design.calibration?.fit?.factors ?? NEUTRAL, cellSize, cellArea, active, isActive, rim, x, z, surface, capacity, initialNutrients, initialOrganic, woodLitter,
    objectTransmission, exposed, pondCover, edgeWeight, rainWeight, drawFraction,
    linkA: Int32Array.from(linkA), linkB: Int32Array.from(linkB), linkDrop: Float64Array.from(linkDrop),
    plants, rootCell: Int32Array.from(rootCell), rootWeight: Float64Array.from(rootWeight),
    canopyCell: Int32Array.from(canopyCell), canopyDistance: Float64Array.from(canopyDistance),
    pairA: Int32Array.from(pairA), pairB: Int32Array.from(pairB), pairDistance: Float64Array.from(pairDistance),
    shades, ponds, buried,
    glassArea: glassSurface(container, meanSurface),
    airVolume: Math.max(0.5, airVolume(container, meanSurface)),
    drainageCapacity: drainage * activeArea,
    bareArea, activeArea,
    scratch: {
      opticalDepth: field(), cellPressure: field(), soilConductance: field(),
      rootConductance: new Float64Array(rootCell.length), pondConductance: new Float64Array(ponds.length),
      top: new Float64Array(plants.length), radius: new Float64Array(plants.length),
      extinction: new Float64Array(plants.length), shade: new Float64Array(plants.length), crowding: new Float64Array(plants.length),
      canopyLight: new Float64Array(plants.length), bodies: new Uint8Array(CELLS),
    },
  }
}

/** Saturación de una celda respecto a su capacidad de campo (0 si no hay sustrato que retenga). */
export const saturation = (water: number, capacity: number): number => (capacity > 0 ? water / capacity : 0)

export const isBuried = (grid: Pick<Grid, 'buried'>, x: number, z: number): boolean =>
  grid.buried.some((o) => Math.hypot(o.x - x, o.z - z) < o.radius)

export const maxWater = (capacity: number): number => capacity * MAX_SATURATION

/** Nutrientes de una celda relativos a la densidad fértil de referencia. */
export const relativeFertility = (nutrients: number, cellArea: number): number => nutrients / (cellArea * FERTILE_DENSITY)
