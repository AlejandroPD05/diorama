import {
  BufferAttribute, BufferGeometry, Euler, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, Quaternion, Vector3, type Material,
} from 'three'
import { hash32 } from '@/core/rng'
import { SPECIES } from '@/domain/species'
import { isPlant, type DioramaDesign, type PlantElement, type PlantSpeciesId } from '@/domain/types'
import type { EcoState } from '@/ecology/types'
import { plantBounds } from '@/domain/extent'
import { groundSampler, wetSampler } from '../core/ground'
import { createGhostTint, tintGhost, type GhostTint } from '../core/materials'
import { InstanceSink, SlotPool } from '../core/pool'
import { createLeafMaterial, createMatMaterial, createMossMaterial, createStemMaterial, floraResources, type FloraResources, type LeafySpecies } from '../core/resources'
import { approach, DEFAULT_VISUAL, vigorOf, visualDelta, visualTarget, type VisualState } from '../core/visual'
import { reliefOf } from '../hardscape/library'
import type { PlantBuilder, PlantContext, PlantHabitat } from './context'
import { buildCreeper } from './creeper'
import { DESERT_BUILDERS } from './desert'
import { buildFern } from './fern'
import { buildFittonia } from './fittonia'
import { buildMoss } from './moss'
import { MossMatPool, MossMatWriter } from './mossMat'
import { buildPeperomia } from './peperomia'
import { buildSyngonium } from './syngonium'
import { TEMPERATE_BUILDERS } from './temperate'

const BUILDERS: Record<PlantSpeciesId, PlantBuilder> = {
  fern: buildFern, fittonia: buildFittonia, creeper: buildCreeper, broadleaf: buildPeperomia, climber: buildSyngonium, moss: buildMoss,
  ...TEMPERATE_BUILDERS, ...DESERT_BUILDERS,
}

/** Tiempo de CPU por fotograma para reconstruir plantas por cambios ecológicos (ms). */
const FRAME_BUDGET = 2.2
/** Altura máxima (dm) de piedra o tronco que el musgo cubre desde el suelo. */
const MOSS_CLIMB = 0.13

const isCarpet = (v: PlantSpeciesId) => SPECIES[v].carpet === true

interface Plant {
  el: PlantElement
  signature: string
  current: VisualState
  built: VisualState
  fresh: boolean
  dirty: boolean
  proxy: Mesh
}

const target: VisualState = { ...DEFAULT_VISUAL }

/**
 * Toda la vegetación en unos pocos draw calls: un pool de hojas por especie, uno de tallos, uno de musgo
 * y los cojines. Cada planta reconstruye solo su tramo cuando cambia de forma visible.
 */
export class VegetationSystem {
  readonly group = new Group()
  private readonly materials: Material[] = []
  private readonly resources: FloraResources
  private readonly leafPools = new Map<LeafySpecies, SlotPool>()
  private readonly stems: SlotPool
  private readonly tufts: SlotPool
  private readonly mats: MossMatPool
  private readonly plants = new Map<string, Plant>()
  private readonly leafSink = new InstanceSink()
  private readonly stemSink = new InstanceSink()
  private readonly matWriter = new MossMatWriter()
  private readonly bushProxy = new IcosahedronGeometry(1, 1)
  private readonly proxyMaterial = new MeshBasicMaterial()
  private habitat: PlantHabitat | null = null
  private rotation = new Quaternion()
  private readonly ghost: GhostTint

  constructor(preview = false) {
    const ghost = preview ? createGhostTint() : null
    this.ghost = ghost
    const r = floraResources.retain()
    this.resources = r
    this.group.name = 'vegetation'
    const keep = <M extends Material>(m: M) => {
      this.materials.push(m)
      return m
    }
    this.stems = new SlotPool(r.stem, keep(createStemMaterial(r, ghost)), { depth: r.stemDepth, name: 'stems' })
    this.tufts = new SlotPool(r.tuft, keep(createMossMaterial(r, ghost)), { castShadow: false, name: 'moss-tufts' })
    this.mats = new MossMatPool(keep(createMatMaterial(r, ghost)))
    this.group.add(this.stems.mesh, this.tufts.mesh, this.mats.mesh)
    this.materials.push(this.proxyMaterial)
    if (ghost) for (const m of this.group.children) m.castShadow = false
  }

  /** Hojas de una especie. Se crean con su primer ejemplar. */
  private leafPool(id: LeafySpecies): SlotPool {
    let pool = this.leafPools.get(id)
    if (!pool) {
      const material = createLeafMaterial(this.resources, id, this.ghost)
      this.materials.push(material)
      pool = new SlotPool(this.resources.leaf(id), material, { depth: this.resources.leafDepth, castShadow: !this.ghost, name: `leaves-${id}` })
      this.leafPools.set(id, pool)
      this.group.add(pool.mesh)
    }
    return pool
  }

  setValid(valid: boolean): void {
    tintGhost(this.ghost, valid)
  }

  setDesign(design: DioramaDesign): void {
    const ground = groundSampler(design)
    const relief = reliefOf(design).map
    const surface = (x: number, z: number) => relief.at(x, z, ground(x, z))
    const wet = wetSampler(design)
    this.habitat = { kind: design.container, ground, surface, wet }
    const alive = new Set<string>()
    for (const el of design.elements) {
      if (!isPlant(el)) continue
      alive.add(el.id)
      const signature = this.sign(el, design.container)
      const plant = this.plants.get(el.id)
      if (!plant) {
        const proxy = new Mesh(isCarpet(el.variant) ? new BufferGeometry() : this.bushProxy, this.proxyMaterial)
        proxy.visible = false
        proxy.userData.elementId = el.id
        proxy.name = `element-${el.id}`
        this.group.add(proxy)
        this.plants.set(el.id, { el, signature, current: { ...DEFAULT_VISUAL }, built: { ...DEFAULT_VISUAL }, fresh: true, dirty: true, proxy })
      } else if (plant.signature !== signature) {
        if (plant.el.variant !== el.variant) this.clearSlots(plant.el)
        plant.el = el
        plant.signature = signature
        plant.dirty = true
      }
    }
    for (const [id, plant] of [...this.plants]) if (!alive.has(id)) this.removePlant(id, plant)
  }

  /** Lee el estado ecológico, lo suaviza y reconstruye lo que haya cambiado, con tiempo acotado. */
  update(eco: EcoState | null, dt: number): void {
    if (!this.habitat) return
    const pending: { plant: Plant; delta: number }[] = []
    for (const plant of this.plants.values()) {
      visualTarget(eco?.plants[plant.el.id], target)
      if (plant.fresh) {
        Object.assign(plant.current, target)
        plant.fresh = false
      } else approach(plant.current, target, Math.min(dt, 0.1))
      if (plant.dirty) this.rebuild(plant)
      else {
        const delta = visualDelta(plant.current, plant.built) / (isCarpet(plant.el.variant) ? 2 : 1)
        if (delta > 1) pending.push({ plant, delta })
      }
    }
    if (!pending.length) return
    pending.sort((a, b) => b.delta - a.delta)
    const start = performance.now()
    for (const { plant } of pending) {
      this.rebuild(plant)
      if (performance.now() - start > FRAME_BUDGET) break
    }
  }

  dispose(): void {
    for (const [id, plant] of [...this.plants]) this.removePlant(id, plant)
    for (const p of [...this.leafPools.values(), this.stems, this.tufts]) p.dispose()
    this.mats.dispose()
    this.bushProxy.dispose()
    for (const m of this.materials) m.dispose()
    floraResources.release()
  }

  private rebuild(plant: Plant): void {
    const h = this.habitat!
    const { el, current } = plant
    const { radius, height } = plantBounds(el, current)
    this.leafSink.reset()
    this.stemSink.reset()
    this.matWriter.used = false
    const carpet = isCarpet(el.variant)
    const origin = new Vector3(el.x, (carpet && el.variant !== 'moss' ? h.surface(el.x, el.z) : h.ground(el.x, el.z)) + el.yOffset, el.z)
    this.rotation.setFromEuler(new Euler(el.rotation[0], el.rotation[1], el.rotation[2]))
    const rotation = this.rotation
    const offset = el.yOffset
    const lifted: PlantHabitat = !carpet ? h : {
      ...h,
      // El musgo tapiza salientes bajos; ante una pared alta se queda al pie y no la cubre como una sábana.
      surface: el.variant === 'moss'
        ? (x, z) => {
            const g = h.ground(x, z)
            const s = h.surface(x, z)
            return (s - g > MOSS_CLIMB * (0.6 + el.scale * 0.5) ? g - 0.05 : s) + offset
          }
        : (x, z) => h.surface(x, z) + offset,
    }
    const c: PlantContext = {
      el, h: lifted, origin, v: current, vigor: vigorOf(current), height, radius, leaves: this.leafSink, stems: this.stemSink, mat: this.matWriter,
      toWorld: (v) => v.applyQuaternion(rotation),
    }
    BUILDERS[el.variant](c)
    if (el.variant === 'moss') {
      this.tufts.set(el.id, this.leafSink)
      this.mats.set(el.id, this.matWriter)
    } else {
      this.leafPool(el.variant).set(el.id, this.leafSink)
      this.stems.set(el.id, this.stemSink)
    }
    if (carpet) this.carpetProxy(plant, lifted, radius)
    else {
      plant.proxy.position.set(el.x, origin.y + height * 0.48, el.z)
      plant.proxy.scale.set(radius * 0.82, height * 0.52, radius * 0.82)
      plant.proxy.updateMatrixWorld()
    }
    Object.assign(plant.built, current)
    plant.dirty = false
  }

  /** Disco que sigue el relieve, para poder señalar musgo y rastreras en pendiente. */
  private carpetProxy(plant: Plant, h: PlantHabitat, radius: number): void {
    const rings = 3, sectors = 14
    const { x: cx, z: cz } = plant.el
    const points = [cx, h.surface(cx, cz) + 0.05, cz]
    const index: number[] = []
    for (let r = 1; r <= rings; r++) {
      for (let s = 0; s < sectors; s++) {
        const a = (s / sectors) * Math.PI * 2
        const x = cx + Math.cos(a) * radius * 0.88 * (r / rings), z = cz + Math.sin(a) * radius * 0.88 * (r / rings)
        points.push(x, h.surface(x, z) + 0.045, z)
        const i = 1 + (r - 1) * sectors + s, j = 1 + (r - 1) * sectors + ((s + 1) % sectors)
        if (r === 1) index.push(0, j, i)
        else index.push(i - sectors, j - sectors, j, i - sectors, j, i)
      }
    }
    plant.proxy.geometry.dispose()
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(points), 3))
    g.setIndex(index)
    plant.proxy.geometry = g
  }

  /** Huella de todo lo que obliga a rehacer una planta, incluido el suelo que tiene debajo. */
  private sign(el: PlantElement, kind: string): string {
    const h = this.habitat!
    const carpet = isCarpet(el.variant)
    const reach = plantBounds(el, { size: 1, spread: carpet ? 0.15 : 0 }).radius
    const n = carpet ? 12 : 5
    let ground = 0
    for (let j = 0; j <= n; j++) {
      for (let i = 0; i <= n; i++) {
        const x = el.x + (i / n - 0.5) * 2 * reach, z = el.z + (j / n - 0.5) * 2 * reach
        const y = carpet ? h.surface(x, z) : h.ground(x, z)
        ground = hash32(ground, Math.round(y * 2000), carpet && h.wet(x, z) ? 1 : 0)
      }
    }
    return [kind, el.variant, el.x, el.z, el.yOffset, ...el.rotation, el.scale, el.seed, ground].join('|')
  }

  private clearSlots(el: PlantElement): void {
    if (el.variant === 'moss') {
      this.tufts.remove(el.id)
      this.mats.remove(el.id)
    } else {
      this.leafPools.get(el.variant)?.remove(el.id)
      this.stems.remove(el.id)
    }
  }

  private removePlant(id: string, plant: Plant): void {
    this.clearSlots(plant.el)
    this.group.remove(plant.proxy)
    if (isCarpet(plant.el.variant)) plant.proxy.geometry.dispose()
    this.plants.delete(id)
  }
}
