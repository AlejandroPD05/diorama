import { Color, Group, Mesh, type BufferGeometry, type MeshStandardMaterial } from 'three'
import { smoothstep } from '@/core/math'
import { biomeOf } from '@/domain/biomes'
import { isInside } from '@/domain/containers'
import type { ContainerKind, DioramaDesign } from '@/domain/types'
import type { EcoState } from '@/ecology/types'
import { groundSampler } from '../core/ground'
import { createGhostTint, tintGhost, type GhostTint } from '../core/materials'
import { InstanceSink, SlotPool } from '../core/pool'
import { createMossMaterial, floraResources, type FloraResources } from '../core/resources'
import { emitSurfaceMoss, groundTransform, hardGeometry, hardKey, isHard, pebbleKeys, type HardElement } from './library'
import { hardMaterial } from './materials'
import { PEBBLE_RADIUS, pebblesGeometry } from './rockGeometry'

/** Tinte del musgo reseco: vira a pardo sin perder el matiz de cada mata. */
const PARCHED = new Color(2.1, 0.92, 0.75)
const LUSH = new Color(1, 1, 1)

/** Saturación media del sustrato: el musgo que coloniza piedra y corteza vive de esa humedad. */
function meanMoisture({ cells }: EcoState): number {
  let water = 0
  let capacity = 0
  for (let i = 0; i < cells.active.length; i++) {
    if (!cells.active[i]) continue
    water += cells.soilWater[i]!
    capacity += cells.soilCapacity[i]!
  }
  return capacity > 0 ? water / capacity : 0
}

interface Piece {
  mesh: Mesh
  keys: string[]
  signature: string
  /** Solo los cantos rodados tienen geometría propia. */
  own: BufferGeometry | null
}

/** Rocas y maderas. Una malla por elemento (seleccionable) y todo su musgo en un único pool. */
export class HardscapeSystem {
  readonly group = new Group()
  private readonly resources: FloraResources
  private readonly rock: MeshStandardMaterial
  private readonly wood: MeshStandardMaterial
  private readonly mossMaterial: MeshStandardMaterial
  private readonly moss: SlotPool
  private readonly pieces = new Map<string, Piece>()
  private readonly sink = new InstanceSink()
  private readonly solid: boolean
  private readonly ghost: GhostTint
  private readonly mossy = { value: 1 }
  /** 1 = musgo y verdín lozanos, 0 = resecos. */
  private readonly vigor = { value: 1 }
  /** Hasta la primera lectura no hay de dónde partir para suavizar. */
  private read = false

  constructor(preview = false) {
    const ghost = preview ? createGhostTint() : null
    this.ghost = ghost
    this.resources = floraResources.retain()
    this.group.name = 'hardscape'
    this.solid = !preview
    this.rock = hardMaterial('rock', this.resources.noise, this.mossy, this.vigor, ghost)
    this.wood = hardMaterial('wood', this.resources.noise, this.mossy, this.vigor, ghost)
    this.mossMaterial = createMossMaterial(this.resources, ghost)
    this.moss = new SlotPool(this.resources.tuft, this.mossMaterial, { castShadow: false, name: 'hardscape-moss' })
    this.group.add(this.moss.mesh)
  }

  setValid(valid: boolean): void {
    tintGhost(this.ghost, valid)
  }

  setDesign(design: DioramaDesign): void {
    const ground = groundSampler(design)
    this.mossy.value = biomeOf(design).mossy ? 1 : 0
    const alive = new Set<string>()
    for (const e of design.elements) {
      if (!isHard(e)) continue
      alive.add(e.id)
      this.place(e, ground, design.container)
    }
    for (const id of [...this.pieces.keys()]) if (!alive.has(id)) this.removePiece(id)
  }

  update(eco: EcoState | null, dt: number): void {
    if (!eco) return
    const target = smoothstep(0.06, 0.34, meanMoisture(eco))
    this.vigor.value += (target - this.vigor.value) * (this.read ? Math.min(1, dt * 2) : 1)
    this.read = true
    this.mossMaterial.color.lerpColors(PARCHED, LUSH, this.vigor.value)
  }

  dispose(): void {
    for (const id of [...this.pieces.keys()]) this.removePiece(id)
    this.moss.dispose()
    this.rock.dispose()
    this.wood.dispose()
    this.mossMaterial.dispose()
    floraResources.release()
  }

  private place(e: HardElement, ground: (x: number, z: number) => number, container: ContainerKind): void {
    const t = groundTransform(e, ground)
    // Los cantos dependen del relieve bajo cada piedra; el resto, solo de su transformación final.
    const local = e.variant === 'pebbles'
      ? container + [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => ground(e.x + ((i % 3) - 1) * PEBBLE_RADIUS * 0.6 * e.scale, e.z + (Math.floor(i / 3) - 1) * PEBBLE_RADIUS * 0.6 * e.scale).toFixed(4)).join()
      : ''
    const signature = [this.mossy.value, e.category, e.variant, e.seed, e.scale, ...t.position.toArray(), ...t.quaternion.toArray(), local].join('|')
    let piece = this.pieces.get(e.id)
    if (piece?.signature === signature) return
    const keys = e.variant === 'pebbles' ? pebbleKeys(e.seed) : [hardKey(e)]
    const shapes = keys.map((k) => hardGeometry.retain(k))
    if (!piece) {
      piece = { mesh: new Mesh(), keys: [], signature: '', own: null }
      piece.mesh.castShadow = this.solid
      piece.mesh.receiveShadow = true
      piece.mesh.userData.elementId = e.id
      piece.mesh.name = `element-${e.id}`
      this.pieces.set(e.id, piece)
      this.group.add(piece.mesh)
    }
    for (const k of piece.keys) hardGeometry.release(k)
    piece.keys = keys
    piece.own?.dispose()
    piece.own = null
    const { mesh } = piece
    if (e.variant === 'pebbles') {
      const c = Math.cos(e.rotation[1]), s = Math.sin(e.rotation[1])
      const base = ground(e.x, e.z)
      piece.own = pebblesGeometry(e.seed, shapes, (x, z, radius) => {
        const wx = e.x + (x * c + z * s) * e.scale, wz = e.z + (z * c - x * s) * e.scale
        const y = ground(wx, wz)
        return isInside(container, wx, y, wz, radius * e.scale) ? (y - base) / e.scale : null
      })
      mesh.geometry = piece.own
    } else mesh.geometry = shapes[0]!
    mesh.material = e.category === 'rock' ? this.rock : this.wood
    mesh.position.copy(t.position)
    mesh.quaternion.copy(t.quaternion)
    mesh.scale.setScalar(t.scale)
    mesh.updateMatrixWorld()
    piece.signature = signature
    this.sink.reset()
    if (this.mossy.value) emitSurfaceMoss(e, t, this.sink)
    this.moss.set(e.id, this.sink)
  }

  private removePiece(id: string): void {
    const piece = this.pieces.get(id)
    if (!piece) return
    this.group.remove(piece.mesh)
    for (const k of piece.keys) hardGeometry.release(k)
    piece.own?.dispose()
    this.moss.remove(id)
    this.pieces.delete(id)
  }
}
