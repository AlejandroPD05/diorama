import { clamp } from '@/core/math'
import { CONTAINERS, footprintHalfExtent, interiorRadiusAt, isInside } from './containers'
import { coreOf, elementBounds, type PlantGrowth } from './extent'
import { SPECIES } from './species'
import { reliefAt, sculptTerrain, substrateThickness, surfaceHeight } from './terrain'
import { isPlant, type ContainerKind, type DioramaDesign, type DioramaElement, type Terrain, type WaterElement } from './types'

/** El sombreado del suelo admite hasta cuatro orillas; más charcas tampoco caben con holgura. */
export const MAX_PONDS = 4
/** Grosor mínimo de sustrato para plantar o excavar (dm). */
const MIN_ROOTING = 0.04

export type PlacementProblem =
  | { reason: 'outside' }
  | { reason: 'too-tall' }
  | { reason: 'too-many-ponds' }
  | { reason: 'no-substrate' }
  | { reason: 'overlap'; with: DioramaElement }

type Point = readonly [number, number]
type Capsule = { a: Point; b: Point; radius: number }

function capsuleOf(e: DioramaElement): Capsule {
  const { half, radius } = coreOf(e)
  const yaw = e.rotation[1]
  const dx = Math.cos(yaw) * half
  const dz = -Math.sin(yaw) * half
  return { a: [e.x - dx, e.z - dz], b: [e.x + dx, e.z + dz], radius }
}

function pointToSegment([px, pz]: Point, [ax, az]: Point, [bx, bz]: Point): number {
  const dx = bx - ax
  const dz = bz - az
  const length2 = dx * dx + dz * dz
  const t = length2 > 0 ? clamp(((px - ax) * dx + (pz - az) * dz) / length2, 0, 1) : 0
  return Math.hypot(px - ax - t * dx, pz - az - t * dz)
}

const cross = ([ax, az]: Point, [bx, bz]: Point, [cx, cz]: Point) => (bx - ax) * (cz - az) - (bz - az) * (cx - ax)

function segmentDistance(p: Capsule, q: Capsule): number {
  if (cross(p.a, p.b, q.a) * cross(p.a, p.b, q.b) < 0 && cross(q.a, q.b, p.a) * cross(q.a, q.b, p.b) < 0) return 0
  return Math.min(pointToSegment(p.a, q.a, q.b), pointToSegment(p.b, q.a, q.b), pointToSegment(q.a, p.a, p.b), pointToSegment(q.b, p.a, p.b))
}

/** Musgo y rastreras trepan por piedra y madera, y conviven con cualquier planta. */
const isCarpet = (e: DioramaElement) => isPlant(e) && SPECIES[e.variant].carpet === true

const isMineral = (e: DioramaElement) => e.category === 'rock' || e.category === 'wood'

/**
 * Separación mínima entre macizos, como fracción de la suma de sus radios; 0 = pueden coincidir.
 * Un tronco apoyado en una piedra o una roca metida en la orilla son composiciones naturales:
 * entre materiales inertes solo se rechaza que uno se trague al otro.
 */
function spacing(a: DioramaElement, b: DioramaElement): number {
  const water = a.category === 'water' || b.category === 'water'
  if (!water && (isCarpet(a) || isCarpet(b))) return a.variant === b.variant ? 1 : 0
  if ((isMineral(a) || a.category === 'water') && (isMineral(b) || b.category === 'water')) return 0.55
  return 0.75
}

/** ¿Se sale del recipiente a la altura del suelo? */
export function isOutside(design: DioramaDesign, element: DioramaElement): boolean {
  const core = capsuleOf(element)
  const y = Math.max(0, surfaceHeight(design, element.x, element.z) + element.yOffset)
  return y > CONTAINERS[design.container].height || [core.a, core.b].some(([x, z]) => !isInside(design.container, x, y, z, core.radius))
}

/** Primer impedimento para que `element` esté donde está, o null si cabe. Ignora al propio elemento. */
export function placementProblem(design: DioramaDesign, element: DioramaElement, growth?: PlantGrowth | null): PlacementProblem | null {
  const { container } = design
  if (!isMineral(element) && !hasGround(design)) return { reason: 'no-substrate' }
  const core = capsuleOf(element)
  const y = Math.max(0, surfaceHeight(design, element.x, element.z) + element.yOffset)
  if (y > CONTAINERS[container].height) return { reason: 'too-tall' }
  for (const [x, z] of [core.a, core.b]) if (!isInside(container, x, y, z, core.radius)) return { reason: 'outside' }

  const { height } = elementBounds(element, growth)
  // Las hojas ceden un poco contra el cristal; la piedra y la madera, no.
  const top = y + height * (isPlant(element) ? 0.85 : 1)
  if (!isInside(container, element.x, top, element.z, isPlant(element) ? 0 : Math.min(core.radius, 0.05))) return { reason: 'too-tall' }

  if (element.category === 'water' && design.elements.filter((e) => e.category === 'water' && e.id !== element.id).length >= MAX_PONDS) {
    return { reason: 'too-many-ponds' }
  }
  for (const other of design.elements) {
    const gap = other.id === element.id ? 0 : spacing(element, other)
    if (gap === 0) continue
    const o = capsuleOf(other)
    if (segmentDistance(core, o) < gap * (core.radius + o.radius)) return { reason: 'overlap', with: other }
  }
  return null
}

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))

/** Hueco libre más próximo al sitio pedido, buscando en espiral; null si no cabe en ninguna parte. */
export function findFreeSpot(design: DioramaDesign, element: DioramaElement, growth?: PlantGrowth | null): DioramaElement | null {
  const reach = 2 * footprintHalfExtent(design.container) * Math.SQRT2
  for (let i = 0; ; i++) {
    const r = 0.05 * Math.sqrt(i)
    if (r > reach) return null
    const candidate = { ...element, x: element.x + r * Math.cos(i * GOLDEN_ANGLE), z: element.z + r * Math.sin(i * GOLDEN_ANGLE) }
    if (!placementProblem(design, candidate, growth)) return candidate
  }
}

/** Excava el vaso de una charca hasta que tenga hondura suficiente. Si ya la tiene, no toca el relieve. */
export function digPond(design: DioramaDesign, pond: WaterElement): Terrain {
  let rim = Infinity
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2
    rim = Math.min(rim, reliefAt(design.terrain, pond.x + Math.cos(a) * pond.scale, pond.z + Math.sin(a) * pond.scale))
  }
  const depth = rim - reliefAt(design.terrain, pond.x, pond.z)
  // Con poco sustrato no se puede ahondar más: insistir solo rebajaría la orilla.
  const wanted = Math.min(0.1 + 0.32 * pond.scale, rim - minRelief(design))
  if (depth >= wanted * 0.8) return design.terrain
  return sculptTerrain(design.terrain, pond.x, pond.z, pond.scale * 1.35, depth - wanted, minRelief(design), Infinity)
}

/** ¿Hay suelo que modelar, plantar o excavar? */
export const hasGround = (design: Pick<DioramaDesign, 'substrate'>) => substrateThickness(design.substrate) >= MIN_ROOTING
/** Relieve más bajo permitido: deja siempre una pizca de sustrato sobre la base. */
export const minRelief = (design: Pick<DioramaDesign, 'substrate'>) => 0.06 - substrateThickness(design.substrate)
/** Relieve más alto permitido: reserva aire para que las plantas quepan. */
export const maxRelief = (design: Pick<DioramaDesign, 'substrate' | 'container'>) =>
  Math.max(minRelief(design) + 0.1, CONTAINERS[design.container].height * 0.62 - substrateThickness(design.substrate))
/** Grosor total máximo de las capas. */
export const maxSubstrate = (container: ContainerKind) => CONTAINERS[container].height * 0.42

/** Semiejes útiles a la altura del suelo. */
function floorAxes(kind: ContainerKind, y: number): Point {
  const f = CONTAINERS[kind].footprint
  if (f.shape === 'rect') return [f.halfX, f.halfZ]
  const r = interiorRadiusAt(kind, y)
  return [r, r]
}

export interface MoveResult {
  design: DioramaDesign
  /** Elementos que no caben en el recipiente nuevo ni reducidos. */
  dropped: DioramaElement[]
}

const BULK: Record<DioramaElement['category'], number> = { water: 0, wood: 1, rock: 2, plant: 3, moss: 4 }

/** Traslada el diseño a otro recipiente: estira el relieve y las posiciones y recoloca lo que choque. */
export function changeContainer(design: DioramaDesign, container: ContainerKind, growthOf: (id: string) => PlantGrowth | null): MoveResult {
  if (container === design.container) return { design, dropped: [] }
  const limit = maxSubstrate(container)
  const total = substrateThickness(design.substrate)
  const substrate = total > limit ? design.substrate.map((l) => ({ ...l, thickness: (l.thickness * limit) / total })) : design.substrate
  const y = substrateThickness(substrate)
  const [ox, oz] = floorAxes(design.container, total)
  const [nx, nz] = floorAxes(container, y)

  const { size } = design.terrain
  const halfExtent = footprintHalfExtent(container)
  const step = (2 * halfExtent) / (size - 1)
  // Sin sustrato el relieve aún no se ve; se conserva para cuando llegue la primera capa.
  const low = y > 0 ? minRelief({ substrate }) : -Infinity
  const high = maxRelief({ substrate, container })
  const heights = design.terrain.heights.map((_, i) =>
    clamp(reliefAt(design.terrain, (((i % size) * step - halfExtent) * ox) / nx, ((Math.floor(i / size) * step - halfExtent) * oz) / nz), low, high))

  let next: DioramaDesign = { ...design, container, substrate, terrain: { size, halfExtent, heights }, elements: [] }
  const dropped: DioramaElement[] = []
  const placed = new Map<string, DioramaElement>()
  // Primero lo voluminoso: lo pequeño encuentra hueco después.
  for (const e of design.elements.toSorted((a, b) => BULK[a.category] - BULK[b.category] || b.scale - a.scale)) {
    const moved = { ...e, x: (e.x * nx) / ox, z: (e.z * nz) / oz }
    let spot: DioramaElement | null = null
    for (const shrink of [1, 0.8, 0.6]) {
      spot = findFreeSpot(next, { ...moved, scale: e.scale * shrink }, growthOf(e.id))
      if (spot) break
    }
    if (!spot) {
      dropped.push(e)
      continue
    }
    placed.set(e.id, spot)
    next = { ...next, elements: [...next.elements, spot] }
    if (spot.category === 'water') next = { ...next, terrain: digPond(next, spot) }
  }
  return { design: { ...next, elements: design.elements.flatMap((e) => placed.get(e.id) ?? []) }, dropped }
}
