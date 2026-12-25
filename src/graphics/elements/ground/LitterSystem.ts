import { Group, Vector3, type Material } from 'three'
import { clamp01, lerp, valueNoise2 } from '@/core/math'
import { createRng, hash32 } from '@/core/rng'
import { biomeOf } from '@/domain/biomes'
import { footprintHalfExtent, isInside } from '@/domain/containers'
import type { DioramaDesign } from '@/domain/types'
import { GRID_SIZE, type EcoState } from '@/ecology/types'
import { emitFree } from '../core/emit'
import { groundSampler, wetSampler } from '../core/ground'
import { InstanceSink, SlotPool } from '../core/pool'
import { createLitterMaterial, floraResources, type FloraResources } from '../core/resources'
import { reliefOf } from '../hardscape/library'

interface Fallen {
  x: number
  z: number
  y: number
  /** Densidad de materia orgánica (unidades/dm²) a partir de la cual aparece. */
  threshold: number
  size: number
  cell: number
  dir: Vector3
  up: Vector3
  arch: number
  curl: number
  fold: number
  phase: number
  brown: number
  young: number
}

const CANDIDATES = 620
/** Humus propio del sustrato (unidades/dm²): no son hojas. */
const HUMUS = 0.25
/** Hojarasca (unidades/dm²) que cubre ~63 % del suelo. */
const LITTER_SCALE = 2.6
/** Restos de un terrario árido: hojitas de crasa secas, no hojarasca de bosque. */
const ARID = { size: 0.45, width: 0.6, brown: 0.35 }
const FOREST = { size: 1, width: 1, brown: 1 }

/** Hojas secas en el suelo; cuántas se ven en cada zona depende de la materia orgánica de su celda. */
export class LitterSystem {
  readonly group = new Group()
  private readonly resources: FloraResources = floraResources.retain()
  private readonly material: Material = createLitterMaterial(this.resources)
  private readonly aridMaterial: Material = createLitterMaterial(this.resources, true)
  private readonly pool = new SlotPool(this.resources.litter, this.material, { depth: this.resources.leafDepth, name: 'leaf-litter' })
  private readonly sink = new InstanceSink()
  private leaves: Fallen[] = []
  private look = FOREST
  private density = new Float32Array(GRID_SIZE * GRID_SIZE)
  private cellArea = 1
  private timer = 0
  private dirty = true
  private key = ''

  constructor() {
    this.group.name = 'leaf-litter'
    this.group.add(this.pool.mesh)
  }

  setDesign(design: DioramaDesign): void {
    const relief = reliefOf(design)
    this.look = biomeOf(design).mossy ? FOREST : ARID
    this.pool.mesh.material = this.look === ARID ? this.aridMaterial : this.material
    const key = `${relief.key}|${design.seed}|${this.look.size}|${design.elements.filter((e) => e.category === 'water').map((e) => [e.x, e.z, e.scale, e.yOffset].join()).join(';')}`
    if (key === this.key) return
    this.key = key
    const half = footprintHalfExtent(design.container)
    const base = groundSampler(design)
    const wet = wetSampler(design)
    const rng = createRng(hash32(design.seed, 5501))
    const ground = (x: number, z: number) => relief.map.at(x, z, base(x, z))
    this.cellArea = (2 * half / GRID_SIZE) ** 2
    this.leaves = []
    for (let i = 0; i < CANDIDATES; i++) {
      // Se consumen siempre los mismos números para que editar un elemento no redistribuya el resto.
      const n = Array.from({ length: 12 }, () => rng.next())
      const x = (n[0]! * 2 - 1) * half, z = (n[1]! * 2 - 1) * half
      const g = base(x, z)
      const y = ground(x, z)
      if (!isInside(design.container, x, y, z, 0.07) || wet(x, z)) continue
      const e = 0.04
      const up = new Vector3(ground(x - e, z) - ground(x + e, z), 2 * e, ground(x, z - e) - ground(x, z + e)).normalize()
      if (up.y < 0.55) continue
      const yaw = n[2]! * Math.PI * 2
      const dir = new Vector3(Math.cos(yaw), 0, Math.sin(yaw))
      dir.addScaledVector(up, -dir.dot(up) + lerp(-0.05, 0.2, n[3]!)).normalize()
      up.x += (n[4]! - 0.5) * 0.5
      up.z += (n[5]! - 0.5) * 0.5
      const clump = valueNoise2(x * 3.1, z * 3.1, design.seed) * 0.35
      // Sobre piedra y madera solo quedan unas pocas.
      const raised = y - g > 0.03 ? 0.45 : 0
      this.leaves.push({
        x, z, y: y + 0.01 + n[6]! * 0.012, threshold: Math.pow(n[7]!, 1.25) * (1 - clump) + raised, size: lerp(0.04, 0.115, Math.pow(n[8]!, 1.6)),
        cell: Math.min(GRID_SIZE - 1, Math.floor(((z + half) / (2 * half)) * GRID_SIZE)) * GRID_SIZE + Math.min(GRID_SIZE - 1, Math.floor(((x + half) / (2 * half)) * GRID_SIZE)),
        dir, up, arch: lerp(-0.7, 0.9, n[9]!), curl: lerp(-0.9, 0.8, n[10]!), fold: lerp(-0.75, 0.25, n[11]!), phase: n[4]!, brown: n[5]! * 0.55, young: n[3]!,
      })
    }
    this.dirty = true
  }

  update(eco: EcoState | null, dt: number): void {
    this.timer += dt
    if (!this.dirty && this.timer < 0.25) return
    this.timer = 0
    let change = this.dirty ? 1 : 0
    const organic = eco?.cells.organic
    for (let i = 0; i < this.density.length; i++) {
      const target = 1 - Math.exp(-Math.max(0, (organic?.[i] ?? 0) / this.cellArea - HUMUS) / LITTER_SCALE)
      const next = this.dirty ? target : lerp(this.density[i]!, target, 0.35)
      change = Math.max(change, Math.abs(next - this.density[i]!) > 0.004 ? 1 : 0)
      this.density[i] = next
    }
    if (!change) return
    this.dirty = false
    this.sink.reset()
    const { size, width, brown } = this.look
    const p = new Vector3()
    for (const l of this.leaves) {
      const grown = clamp01((this.density[l.cell]! - l.threshold) / 0.05)
      if (grown <= 0) continue
      const s = l.size * size * (0.4 + 0.6 * grown)
      emitFree(this.sink, p.set(l.x, l.y, l.z), l.dir, l.up, s * width, s, s, [l.arch, l.curl, l.fold, l.phase], [0, l.brown * brown, l.young, 0.55 + 0.45 * l.phase], l.y, 0)
    }
    this.pool.set('litter', this.sink)
  }

  dispose(): void {
    this.pool.dispose()
    this.material.dispose()
    this.aridMaterial.dispose()
    floraResources.release()
  }
}
