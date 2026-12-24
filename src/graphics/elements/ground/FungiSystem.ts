import { Group, Vector3, type Material } from 'three'
import { clamp01, lerp, smoothstep } from '@/core/math'
import type { ContainerKind, DioramaDesign } from '@/domain/types'
import type { EcoState, FungusBody } from '@/ecology/types'
import { chance, emitFree, pullInside } from '../core/emit'
import { groundSampler } from '../core/ground'
import { InstanceSink, SlotPool } from '../core/pool'
import { createFungusMaterial, floraResources, type FloraResources } from '../core/resources'
import { reliefOf } from '../hardscape/library'

interface Cluster {
  body: FungusBody
  size: number
  age: number
  /** Retirada progresiva cuando el motor elimina el cuerpo. */
  fading: number
  builtSize: number
  builtAge: number
  builtFade: number
}

const p = new Vector3()
const dir = new Vector3()
const up = new Vector3()

/** Grupos de setas pequeñas: nacen, abren el sombrero, se marchitan y desaparecen sin crear objetos por grupo. */
export class FungiSystem {
  readonly group = new Group()
  private readonly resources: FloraResources = floraResources.retain()
  private readonly material: Material = createFungusMaterial(this.resources)
  private readonly pool = new SlotPool(this.resources.mushroom, this.material, { depth: this.resources.fungusDepth, name: 'fungi' })
  private readonly sink = new InstanceSink()
  private readonly clusters = new Map<string, Cluster>()
  private surface: (x: number, z: number) => number = () => 0
  private kind: ContainerKind = 'dome'
  private moved = true
  private reliefKey = ''

  constructor() {
    this.group.name = 'fungi'
    this.group.add(this.pool.mesh)
  }

  setDesign(design: DioramaDesign): void {
    const ground = groundSampler(design)
    const relief = reliefOf(design)
    this.surface = (x, z) => {
      const g = ground(x, z)
      const s = relief.map.at(x, z, g)
      // Bajo un tronco o una roca alta el cuerpo nace al pie, no en la cima.
      return s - g > 0.4 ? g : s
    }
    this.kind = design.container
    // Mover una planta no cambia el suelo de las setas.
    if (relief.key !== this.reliefKey) this.moved = true
    this.reliefKey = relief.key
  }

  update(eco: EcoState | null, dt: number): void {
    const k = 1 - Math.exp(-Math.min(dt, 0.1) / 0.6)
    const seen = new Set<string>()
    for (const body of eco?.fungi ?? []) {
      seen.add(body.id)
      const c = this.clusters.get(body.id)
      if (!c) this.clusters.set(body.id, { body, size: body.size * 0.15, age: body.ageDays, fading: 0, builtSize: -1, builtAge: -1, builtFade: 0 })
      else {
        c.body = body
        c.size += (clamp01(body.size) - c.size) * k
        c.age = body.ageDays
        c.fading = Math.max(0, c.fading - k)
      }
    }
    for (const [id, c] of this.clusters) {
      if (!seen.has(id)) {
        c.fading += Math.min(dt, 0.1) / 1.6
        if (c.fading >= 1) {
          this.pool.remove(id)
          this.clusters.delete(id)
          continue
        }
      }
      if (!this.moved && Math.abs(c.size - c.builtSize) < 0.01 && Math.abs(c.age - c.builtAge) < 0.25 && Math.abs(c.fading - c.builtFade) < 0.03) continue
      this.build(c)
      this.pool.set(id, this.sink)
      c.builtSize = c.size
      c.builtAge = c.age
      c.builtFade = c.fading
    }
    this.moved = false
  }

  dispose(): void {
    this.pool.dispose()
    this.material.dispose()
    floraResources.release()
  }

  private build(c: Cluster): void {
    this.sink.reset()
    const { seed, x, z } = c.body
    const count = 3 + Math.floor(chance(seed, 0, 1) * 5)
    const species = chance(seed, 0, 2)
    const aged = Math.max(smoothstep(7, 16, c.age), smoothstep(0, 1, c.fading))
    for (let i = 0; i < count; i++) {
      const r1 = chance(seed, i, 3), r2 = chance(seed, i, 4), r3 = chance(seed, i, 5), r4 = chance(seed, i, 6)
      const birth = (i / count) * 0.45
      const g = smoothstep(birth, birth + 0.55, c.size)
      if (g < 0.03) continue
      const a = r1 * Math.PI * 2
      const spread = i === 0 ? 0 : lerp(0.025, 0.095, Math.sqrt(r2))
      p.set(x + Math.cos(a) * spread, 0, z + Math.sin(a) * spread)
      p.y = this.surface(p.x, p.z)
      pullInside(this.kind, p, 0.06)
      const height = lerp(0.05, 0.115, i === 0 ? 0.6 + 0.4 * r3 : r3 * 0.85) * lerp(0.25, 1, g) * (1 - aged * 0.35)
      p.y = this.surface(p.x, p.z) - 0.004
      dir.set(Math.cos(a) * (0.28 * r2 + aged * 0.3), 1, Math.sin(a) * (0.28 * r2 + aged * 0.3)).normalize()
      up.set(-Math.cos(a), 0.1, -Math.sin(a))
      const open = clamp01(g * 1.15 - 0.25 + (r4 - 0.5) * 0.4)
      emitFree(this.sink, p, dir, up, height, height, height, [lerp(-0.45, 0.1, r4) + aged * 0.9, lerp(0.6, 0.98, r4) * (1 - aged * 0.25), open, r1],
        [0, aged, clamp01(species + (r2 - 0.5) * 0.16), lerp(0.75, 1, r3)], p.y, 0.2)
    }
  }
}
