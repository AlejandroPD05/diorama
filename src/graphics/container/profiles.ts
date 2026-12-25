import { BufferAttribute, BufferGeometry, LatheGeometry, PlaneGeometry, Vector2 } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { smoothstep } from '@/core/math'
import { CONTAINERS, interiorRadiusAt } from '@/domain/containers'
import type { ContainerKind } from '@/domain/types'
import { detail } from '../shared/detail'

/** Grosor del vidrio (dm): 5 mm. */
export const GLASS = 0.05
const segmentsAround = () => (detail.light ? 56 : 112)

/** Cota de la mesa bajo cada recipiente (y = 0 es la base interior). */
export const FLOOR_Y: Record<ContainerKind, number> = { dome: -0.36, sphere: -0.1, cylinder: -0.12, box: -0.08 }

type P = readonly [r: number, y: number, fillet?: number]

/** Perfil (r, y) con esquinas redondeadas. */
function rounded(points: readonly P[], steps = 4): Vector2[] {
  const out: Vector2[] = []
  points.forEach((p, i) => {
    const prev = points[i - 1]
    const next = points[i + 1]
    const fillet = p[2] ?? 0
    const c = new Vector2(p[0], p[1])
    if (!prev || !next || fillet <= 0) {
      out.push(c)
      return
    }
    const a = new Vector2(prev[0], prev[1]).sub(c)
    const b = new Vector2(next[0], next[1]).sub(c)
    const start = c.clone().addScaledVector(a.clone().normalize(), Math.min(fillet, a.length() * 0.49))
    const end = c.clone().addScaledVector(b.clone().normalize(), Math.min(fillet, b.length() * 0.49))
    for (let s = 0; s <= steps; s++) {
      const t = s / steps
      out.push(new Vector2(
        (1 - t) * (1 - t) * start.x + 2 * t * (1 - t) * c.x + t * t * end.x,
        (1 - t) * (1 - t) * start.y + 2 * t * (1 - t) * c.y + t * t * end.y,
      ))
    }
  })
  return out
}

/** Revolución cuyas normales apuntan a la derecha del sentido de avance: perfil ascendente = hacia fuera. */
function lathe(points: Vector2[], layer = 0, segments = segmentsAround()): BufferGeometry {
  const g = new LatheGeometry(points.map((p) => new Vector2(Math.max(0, p.x), p.y)), segments)
  g.deleteAttribute('uv')
  return tag(g, layer)
}

/** Perímetro (dm) y capa: 0 = cara exterior, 1 = cara interior. */
function tag(g: BufferGeometry, layer: number): BufferGeometry {
  const p = g.getAttribute('position')
  const n = g.getAttribute('normal')
  const data = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    data[i * 2] = Math.atan2(n.getX(i), n.getZ(i))
    data[i * 2 + 1] = layer
  }
  g.setAttribute('aShell', new BufferAttribute(data, 2))
  return g
}

function ring(radius: number, y: number, rx: number, ry: number, squash = 1): Vector2[] {
  const pts: Vector2[] = []
  for (let i = 0; i <= 12; i++) {
    const a = -Math.PI / 2 + (i / 12) * Math.PI * 2
    pts.push(new Vector2(radius + Math.cos(a) * rx, y + Math.sin(a) * ry * (Math.sin(a) > 0 ? squash : 1)))
  }
  return pts
}

function merge(parts: BufferGeometry[]): BufferGeometry {
  const flat = parts.map((g) => (g.index ? g.toNonIndexed() : g))
  const m = mergeGeometries(flat, false)
  for (const g of new Set([...parts, ...flat])) g.dispose()
  m.computeBoundingSphere()
  return m
}

const wallProfile = (kind: ContainerKind, y0: number, y1: number, offset: number, rows: number): Vector2[] => {
  const pts: Vector2[] = []
  for (let i = 0; i <= rows; i++) {
    const y = y0 + ((y1 - y0) * i) / rows
    pts.push(new Vector2(interiorRadiusAt(kind, Math.max(0, y)) + offset, y))
  }
  return pts
}

/** Casquete de la campana, muestreado por ángulo para que el polo quede suave. */
const domeProfile = (offset: number, from: number): Vector2[] => {
  const { height, footprint } = CONTAINERS.dome
  const R = footprint.shape === 'circle' ? footprint.radius : 1
  const pts = [new Vector2(R + offset, from)]
  for (const y of [0.4, 0.8, 1.2]) pts.push(new Vector2(R + offset, y))
  // El tramo recto acaba donde el radio interior empieza a cerrarse.
  let straight = 0
  while (interiorRadiusAt('dome', straight + 0.01) >= R - 1e-6) straight += 0.01
  const cap = height - straight
  for (let i = 0; i <= 26; i++) {
    const a = (i / 26) * (Math.PI / 2)
    pts.push(new Vector2(Math.cos(a) * (R + offset), straight + Math.sin(a) * (cap + offset)))
  }
  return pts
}

const sphereProfile = (offset: number, from: number, neckTop: number): Vector2[] => {
  const pts: Vector2[] = []
  const { height, footprint } = CONTAINERS.sphere
  const R = footprint.shape === 'circle' ? footprint.radius : 1
  const cy = height / 2
  const a0 = Math.asin((from - cy) / (R + offset))
  const a1 = Math.asin((height - 0.02 - cy) / R)
  for (let i = 0; i <= 34; i++) {
    const a = a0 + ((a1 - a0) * i) / 34
    pts.push(new Vector2(Math.cos(a) * (R + offset), cy + Math.sin(a) * (R + offset)))
  }
  // Cuello corto que se endereza antes del labio.
  const last = pts.at(-1)!
  const neck = 1.005 + offset
  for (let i = 1; i <= 7; i++) {
    const t = i / 7
    const y = last.y + (neckTop - last.y) * t
    pts.push(new Vector2(neck + (last.x - neck) * (1 - t) ** 2.4, y))
  }
  return pts
}

/** Piezas que se mueven juntas: el cuerpo del recipiente o su tapa. */
export interface VesselPart {
  /** Paredes exterior e interior: se pintan por detrás y por delante del contenido. */
  shell: BufferGeometry | null
  /** Vidrio macizo: labios, pomos, fondos y aristas pulidas. */
  solid: BufferGeometry | null
  /** Cara interior, para el vaho. */
  mist: BufferGeometry | null
  wood: BufferGeometry | null
  cork: BufferGeometry | null
}

export interface VesselGeometry {
  body: VesselPart
  lid: VesselPart
  /** Corcho que mantiene entreabierta la campana. */
  wedge: BufferGeometry | null
  /** Cota superior de la zona empañable. */
  top: number
}

const part = (p: Partial<VesselPart>): VesselPart => ({ shell: null, solid: null, mist: null, wood: null, cork: null, ...p })

function dome(): VesselGeometry {
  const top = CONTAINERS.dome.height + GLASS
  const knob = rounded([
    [0.001, top - 0.03], [0.17, top - 0.022], [0.115, top + 0.035, 0.05], [0.07, top + 0.085, 0.03], [0.078, top + 0.115, 0.02],
    [0.17, top + 0.16, 0.06], [0.205, top + 0.25, 0.07], [0.165, top + 0.345, 0.07], [0.07, top + 0.385, 0.05], [0.001, top + 0.388],
  ])
  const wood = rounded([
    [0.001, -0.36], [1.63, -0.36, 0.02], [1.7, -0.325, 0.025], [1.7, -0.285, 0.02], [1.63, -0.262, 0.018], [1.645, -0.215, 0.05],
    [1.77, -0.175, 0.03], [1.815, -0.115, 0.05], [1.775, -0.052, 0.035], [1.68, -0.04, 0.01], [1.665, -0.008, 0.012], [1.545, 0.0, 0.012],
    [1.535, -0.045, 0.004], [1.432, -0.045, 0.004], [1.43, 0.0, 0.006], [0.001, 0.0],
  ], 3)
  return {
    body: part({ wood: lathe(wood, 0, 128) }),
    // La campana entera hace de tapa.
    lid: part({
      shell: merge([lathe(domeProfile(GLASS, -0.03)), lathe(domeProfile(0, -0.03), 1)]),
      solid: merge([lathe(knob, 0, 64), lathe(ring(1.478, 0.004, 0.045, 0.036), 0)]),
      mist: lathe(domeProfile(-0.004, 0.02), 1),
    }),
    wedge: lathe(rounded([[0.001, 0], [0.085, 0, 0.01], [0.1, 1, 0.01], [0.001, 1]]), 0, 32),
    top: CONTAINERS.dome.height,
  }
}

function sphere(): VesselGeometry {
  const lip = 3.0
  const lid = (offset: number): Vector2[] => {
    const pts: Vector2[] = []
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * (Math.PI / 2)
      pts.push(new Vector2(Math.cos(a) * (1.06 + offset), lip + 0.075 + Math.sin(a) ** 1.15 * (0.2 + offset)))
    }
    return pts
  }
  const r0 = interiorRadiusAt('sphere', 0)
  const bottom = rounded([[0.001, -0.1], [r0 - 0.12, -0.1, 0.05], [r0 - 0.02, -0.055, 0.05], [r0 + 0.045, 0.012, 0.01], [0.001, 0.0]])
  const gasket = rounded([[0.86, 2.9], [0.965, 2.9, 0.012], [0.995, 3.045], [1.075, 3.045, 0.01], [1.075, 3.085, 0.012], [0.86, 3.085, 0.01], [0.86, 2.9]])
  const knob = rounded([[0.001, 3.3], [0.13, 3.3, 0.01], [0.105, 3.36, 0.03], [0.165, 3.42, 0.03], [0.175, 3.485, 0.03], [0.13, 3.525, 0.03], [0.001, 3.53]])
  return {
    body: part({
      shell: merge([lathe(sphereProfile(GLASS, -0.02, lip)), lathe(sphereProfile(0, 0, lip), 1)]),
      solid: merge([lathe(bottom), lathe(ring(1.034, lip, 0.05, 0.045))]),
      mist: lathe(sphereProfile(-0.004, 0.02, lip - 0.1), 1),
    }),
    lid: part({ shell: merge([lathe(lid(GLASS * 0.8)), lathe(lid(0), 1)]), solid: lathe(ring(1.085, lip + 0.085, 0.032, 0.03)), cork: merge([lathe(gasket), lathe(knob, 0, 64)]) }),
    wedge: null,
    top: CONTAINERS.sphere.height,
  }
}

function cylinder(): VesselGeometry {
  const lip = 3.3
  const R = interiorRadiusAt('cylinder', 0)
  const bottom = rounded([[0.001, -0.12], [R - 0.06, -0.12, 0.04], [R + 0.025, -0.075, 0.06], [R + GLASS, 0.012, 0.02], [0.001, 0.0]])
  const cork = rounded([[0.001, 3.1], [R - 0.05, 3.1, 0.03], [R - 0.012, 3.3], [R + 0.02, 3.54, 0.045], [R - 0.03, 3.585, 0.03], [0.001, 3.59]])
  return {
    body: part({
      shell: merge([lathe(wallProfile('cylinder', -0.02, lip, GLASS, 12)), lathe(wallProfile('cylinder', 0, lip, 0, 12), 1)]),
      solid: merge([lathe(bottom), lathe(ring(R + 0.03, lip, 0.056, 0.05))]),
      mist: lathe(wallProfile('cylinder', 0.02, 3.09, -0.004, 24), 1),
    }),
    lid: part({ cork: lathe(cork, 0, 128) }),
    wedge: null,
    top: 3.1,
  }
}

/** Panel vertical subdividido; `axis` indica la normal y `u0` el arranque de su tramo de perímetro. */
function panel(axis: 'x' | 'z', sign: 1 | -1, at: number, half: number, y0: number, y1: number, layer: number, u0: number): BufferGeometry {
  const nu = 6
  const nv = 6
  const position: number[] = []
  const normal: number[] = []
  const shell: number[] = []
  const index: number[] = []
  for (let v = 0; v <= nv; v++) {
    for (let u = 0; u <= nu; u++) {
      const s = ((u / nu) * 2 - 1) * half
      const y = y0 + ((y1 - y0) * v) / nv
      if (axis === 'z') position.push(s * sign, y, at * sign)
      else position.push(at * sign, y, -s * sign)
      normal.push(axis === 'x' ? sign : 0, 0, axis === 'z' ? sign : 0)
      shell.push(u0 + s, layer)
      if (u < nu && v < nv) {
        const k = v * (nu + 1) + u
        index.push(k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1)
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(Float32Array.from(position), 3))
  g.setAttribute('normal', new BufferAttribute(Float32Array.from(normal), 3))
  g.setAttribute('aShell', new BufferAttribute(Float32Array.from(shell), 2))
  g.setIndex(index)
  return g
}

function bar(w: number, h: number, d: number, x: number, y: number, z: number, bevel = 0.009): BufferGeometry {
  const g = new RoundedBoxGeometry(w, h, d, 2, bevel)
  g.deleteAttribute('uv')
  g.translate(x, y, z)
  return tag(g, 0)
}

/** Descarta las caras horizontales de una pieza: las grandes superficies planas se pintan como pared, no como lente. */
function onlyEdges(g: BufferGeometry): BufferGeometry {
  const n = g.getAttribute('normal')
  const index: number[] = []
  for (let i = 0; i < n.count; i += 3) {
    if (Math.abs(n.getY(i) + n.getY(i + 1) + n.getY(i + 2)) < 2.94) index.push(i, i + 1, i + 2)
  }
  g.setIndex(index)
  return g
}

/** Luna horizontal con la normal hacia arriba. */
function slab(hx: number, hz: number, y: number, layer: number): BufferGeometry {
  const g = new PlaneGeometry(2 * hx, 2 * hz, 8, 5).rotateX(-Math.PI / 2).translate(0, y, 0)
  g.deleteAttribute('uv')
  return tag(g, layer)
}

function box(): VesselGeometry {
  const { height, footprint } = CONTAINERS.box
  const hx = footprint.shape === 'rect' ? footprint.halfX : 1
  const hz = footprint.shape === 'rect' ? footprint.halfZ : 1
  const h = height
  const walls = (offset: number, layer: number, y0: number, y1: number) => [
    panel('z', 1, hz + offset, hx + offset, y0, y1, layer, 0),
    panel('x', 1, hx + offset, hz + offset, y0, y1, layer, 10),
    panel('z', -1, hz + offset, hx + offset, y0, y1, layer, 20),
    panel('x', -1, hx + offset, hz + offset, y0, y1, layer, 30),
  ]
  const edge = GLASS + 0.004
  const solids: BufferGeometry[] = []
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) solids.push(bar(edge, h, edge, sx * (hx + GLASS / 2), h / 2, sz * (hz + GLASS / 2)))
  }
  for (const s of [-1, 1]) {
    // Cantos superiores pulidos de las cuatro lunas.
    solids.push(bar(2 * hx, 0.028, GLASS, 0, h - 0.012, s * (hz + GLASS / 2)))
    solids.push(bar(GLASS, 0.028, 2 * hz, s * (hx + GLASS / 2), h - 0.012, 0))
  }
  solids.push(bar(2 * (hx + GLASS), 0.075, 2 * (hz + GLASS), 0, -0.04, 0, 0.014))
  const lidY = h + 0.034
  const lidX = hx + GLASS + 0.025
  const lidZ = hz + GLASS + 0.025
  const lid = [slab(lidX - 0.012, lidZ - 0.012, lidY + 0.025, 0), slab(lidX - 0.012, lidZ - 0.012, lidY - 0.025, 1)]
  const pull = rounded([
    [0.001, lidY + 0.024], [0.1, lidY + 0.024, 0.01], [0.075, lidY + 0.07, 0.03], [0.12, lidY + 0.12, 0.03], [0.125, lidY + 0.155, 0.02], [0.09, lidY + 0.178, 0.02], [0.001, lidY + 0.18],
  ])
  return {
    body: part({ shell: merge([...walls(GLASS, 0, 0, h - 0.02), ...walls(0, 1, 0, h - 0.02)]), solid: merge(solids), mist: merge(walls(-0.004, 1, 0.01, h - 0.02)) }),
    lid: part({ shell: merge(lid), solid: onlyEdges(bar(2 * lidX, 0.05, 2 * lidZ, 0, lidY, 0, 0.012)), cork: lathe(pull, 0, 64) }),
    wedge: null,
    top: h,
  }
}

const BUILDERS: Record<ContainerKind, () => VesselGeometry> = { dome, sphere, cylinder, box }

export const buildVessel = (kind: ContainerKind): VesselGeometry => BUILDERS[kind]()

export interface LidPose {
  position: readonly [number, number, number]
  /** Giro en torno al eje Z. */
  tilt: number
  /** Altura a la que queda la campana sobre sus corchos. */
  gap: number
}

/** Radio del borde de la campana, donde apoya. */
export const DOME_RIM = 1.478

/**
 * Dónde queda la tapa con una apertura de 0 a 1. La luna del rectangular se corre hacia atrás, donde no se sale de la vista; los tapones
 * salen del cuello y se apartan apoyados en el borde; la campana sube recta sobre tres corchos: inclinada, su pared
 * cortaría el sustrato y las plantas.
 */
export function lidPose(kind: ContainerKind, opening: number): LidPose {
  if (kind === 'box') return { position: [0, 0, -0.95 * opening], tilt: 0, gap: 0 }
  if (kind === 'dome') {
    const gap = 0.26 * Math.pow(opening, 0.75)
    return { position: [0, gap, 0], tilt: 0, gap }
  }
  const out = smoothstep(0, 0.3, opening)
  const reach = kind === 'sphere' ? 0.85 : 0.95
  return { position: [-reach * smoothstep(0.12, 1, opening), (kind === 'sphere' ? 0.15 : 0.26) * out, 0], tilt: Math.sin(Math.PI * out) * 0.05, gap: 0 }
}

/** Planta exterior de apoyo (halfX, halfZ, 1 si es circular), para la oclusión de contacto en la mesa. */
export function vesselFootprint(kind: ContainerKind): readonly [number, number, number] {
  if (kind === 'box') return [2.15, 1.25, 0]
  const r = kind === 'dome' ? 1.67 : kind === 'sphere' ? 0.98 : 1.27
  return [r, r, 1]
}
