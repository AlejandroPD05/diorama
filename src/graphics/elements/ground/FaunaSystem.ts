import { Color, DoubleSide, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshStandardMaterial, Sphere, Vector3 } from 'three'
import { clamp, clamp01, lerp } from '@/core/math'
import { createRng, type Rng } from '@/core/rng'
import { footprintHalfExtent, isInside } from '@/domain/containers'
import { FAUNA_IDS, type FaunaId } from '@/domain/fauna'
import type { DioramaDesign } from '@/domain/types'
import { GRID_SIZE, type EcoState } from '@/ecology/types'
import { groundSampler, wetSampler } from '../core/ground'
import { floraClock } from '../core/materials'
import { reliefOf } from '../hardscape/library'
import { faunaGeometry } from './faunaGeometry'

/** Aspecto y modales de cada grupo. Largo en dm y velocidad en dm/s: los de un animal real algo ampliado. */
const TRAITS: Record<FaunaId, { max: number; share: number; length: [number, number]; speed: [number, number]; walk: [number, number]; rest: [number, number]; hop: number; shy: number; colors: [string, string]; castShadow: boolean }> = {
  springtails: { max: 150, share: 0.6, length: [0.02, 0.034], speed: [0.01, 0.03], walk: [0.6, 2.4], rest: [0.4, 4], hop: 0.09, shy: 0.2, colors: ['#e9e6dc', '#c9c8c4'], castShadow: false },
  isopods: { max: 26, share: 1, length: [0.07, 0.115], speed: [0.05, 0.11], walk: [1.5, 6], rest: [0.8, 7], hop: 0, shy: 1, colors: ['#a59a88', '#6f675e'], castShadow: true },
}

interface Animal {
  x: number
  z: number
  y: number
  heading: number
  /** Giro que lleva mientras anda (rad/s). */
  turn: number
  speed: number
  /** Tiempo que le queda andando o quieto (s). */
  timer: number
  walking: boolean
  /** Salto en curso, 0–1; −1 en el suelo. */
  hop: number
  gait: number
  length: number
  tint: number
  /** 0–1: entra y sale creciendo, sin aparecer de golpe. */
  shown: number
  leaving: boolean
}

const HOP_SECONDS = 0.28
const HOP_LENGTH = 0.16
const HOP_HEIGHT = 0.09
/** Desnivel que ya no suben (dm por paso de tanteo). */
const PROBE = 0.05
const MAX_STEP = 0.06

const matrix = new Matrix4()
const side = new Vector3()
const up = new Vector3()
const ahead = new Vector3()

/**
 * Animales del suelo. El motor solo sabe cuántos hay en cada zona; aquí se reparte una muestra por esas zonas y se le da
 * movimiento. Andan a su ritmo real aunque el ecosistema corra a cien veces la velocidad, y con el movimiento reducido
 * se quedan quietos.
 */
export class FaunaSystem {
  readonly group = new Group()
  private readonly swarms: Swarm[]

  constructor() {
    this.group.name = 'fauna'
    this.swarms = FAUNA_IDS.map((id, i) => new Swarm(id, 7100 + i))
    this.group.add(...this.swarms.map((s) => s.mesh))
  }

  setDesign(design: DioramaDesign): void {
    const relief = reliefOf(design)
    const base = groundSampler(design)
    const ground: Ground = {
      design, half: footprintHalfExtent(design.container), wet: wetSampler(design), surface: (x, z) => relief.map.at(x, z, base(x, z)),
    }
    for (const s of this.swarms) s.settle(ground)
  }

  update(eco: EcoState | null, dt: number): void {
    if (!eco) return
    for (const s of this.swarms) s.update(eco, Math.min(dt, 0.05))
  }

  dispose(): void {
    for (const s of this.swarms) s.dispose()
  }
}

interface Ground {
  design: DioramaDesign
  half: number
  wet: (x: number, z: number) => boolean
  surface: (x: number, z: number) => number
}

class Swarm {
  readonly mesh: InstancedMesh
  private readonly id: FaunaId
  private readonly rng: Rng
  private readonly animals: Animal[] = []
  private readonly gait: InstancedBufferAttribute
  private ground: Ground | null = null

  constructor(id: FaunaId, seed: number) {
    this.id = id
    this.rng = createRng(seed)
    const { max, castShadow, colors } = TRAITS[id]
    const geometry = faunaGeometry(id)
    this.gait = new InstancedBufferAttribute(new Float32Array(max), 1).setUsage(DynamicDrawUsage)
    geometry.setAttribute('aGait', this.gait)
    this.mesh = new InstancedMesh(geometry, chitin(id), max)
    this.mesh.name = `fauna-${id}`
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    const [pale, dark] = colors.map((c) => new Color(c)) as [Color, Color]
    for (let i = 0; i < max; i++) this.mesh.setColorAt(i, pale.clone().lerp(dark, this.rng.next()))
    this.mesh.count = 0
    this.mesh.visible = false
    this.mesh.frustumCulled = false
    this.mesh.boundingSphere = new Sphere(new Vector3(0, 1, 0), 4)
    this.mesh.castShadow = castShadow
    this.mesh.receiveShadow = true
    this.mesh.raycast = () => undefined
  }

  /** Tras una edición, quien se ha quedado bajo una charca o fuera del cristal se va. */
  settle(ground: Ground): void {
    this.ground = ground
    // Quien ya no cabe no puede despedirse al otro lado del cristal.
    const { container } = ground.design
    const inside = this.animals.filter((a) => isInside(container, a.x, ground.surface(a.x, a.z), a.z, 0.08))
    this.animals.splice(0, this.animals.length, ...inside)
    for (const a of this.animals) {
      a.y = ground.surface(a.x, a.z)
      if (ground.wet(a.x, a.z)) a.leaving = true
    }
  }

  update(eco: EcoState, dt: number): void {
    const { ground, rng } = this
    if (!ground) return
    const { max, share } = TRAITS[this.id]
    const population = eco.cells[this.id]
    let total = 0
    for (const n of population) total += n
    const light = clamp01(eco.daylight)
    // Huyen de la luz: de día muchos están escondidos.
    const wanted = total < 1 ? 0 : Math.max(1, Math.min(max, Math.round(total * share * (1 - 0.55 * TRAITS[this.id].shy * light))))
    const still = floraClock.uSway.value === 0
    const staying = this.animals.reduce((n, a) => n + (a.leaving ? 0 : 1), 0)
    for (let i = staying; i < wanted && this.animals.length < max; i++) {
      const animal = this.spawn(population, total)
      if (!animal) break
      // Al abrir un proyecto ya están ahí; después entran poco a poco.
      if (staying === 0) animal.shown = 1
      this.animals.push(animal)
    }
    for (let i = staying; i > wanted; i--) {
      const last = this.animals.findLast((a) => !a.leaving)
      if (last) last.leaving = true
    }
    for (let i = this.animals.length - 1; i >= 0; i--) {
      const a = this.animals[i]!
      a.shown = clamp01(a.shown + (a.leaving ? -dt : dt) / 1.2)
      if (a.leaving && a.shown === 0) this.animals.splice(i, 1)
      else if (!still) this.move(a, dt, population, light, rng)
    }
    this.draw(ground)
  }

  dispose(): void {
    this.mesh.dispose()
    this.mesh.geometry.dispose()
    ;(this.mesh.material as MeshStandardMaterial).dispose()
  }

  private cellOf(x: number, z: number): number {
    const at = (v: number) => clamp(Math.floor(((v + this.ground!.half) / (2 * this.ground!.half)) * GRID_SIZE), 0, GRID_SIZE - 1)
    return at(z) * GRID_SIZE + at(x)
  }

  private isFree(x: number, z: number): boolean {
    const { design, wet, surface } = this.ground!
    return isInside(design.container, x, surface(x, z), z, 0.08) && !wet(x, z)
  }

  private spawn(population: readonly number[], total: number): Animal | null {
    const { rng } = this
    const { length } = TRAITS[this.id]
    const size = (2 * this.ground!.half) / GRID_SIZE
    for (let attempt = 0; attempt < 12; attempt++) {
      let remaining = rng.next() * total
      const c = population.findIndex((n) => (remaining -= n) < 0)
      if (c < 0) continue
      const x = ((c % GRID_SIZE) + rng.next()) * size - this.ground!.half
      const z = (Math.floor(c / GRID_SIZE) + rng.next()) * size - this.ground!.half
      if (!this.isFree(x, z)) continue
      return {
        x, z, y: this.ground!.surface(x, z), heading: rng.range(0, Math.PI * 2), turn: 0, speed: 0, timer: rng.range(0, 3), walking: false, hop: -1, gait: rng.range(0, 6),
        length: lerp(length[0], length[1], rng.next()), tint: rng.next(), shown: 0, leaving: false,
      }
    }
    return null
  }

  private move(a: Animal, dt: number, population: readonly number[], light: number, rng: Rng): void {
    const { walk, rest, speed, hop, shy } = TRAITS[this.id]
    a.timer -= dt
    if (a.hop >= 0) {
      a.hop += dt / HOP_SECONDS
      this.advance(a, (HOP_LENGTH / HOP_SECONDS) * dt, dt)
      if (a.hop >= 1) a.hop = -1
      return
    }
    if (a.timer <= 0) {
      a.walking = !a.walking
      // Con luz andan menos y se paran más.
      a.timer = a.walking ? rng.range(walk[0], walk[1]) : rng.range(rest[0], rest[1]) * (1 + shy * light)
      if (a.walking) {
        a.speed = rng.range(speed[0], speed[1])
        a.turn = rng.range(-0.7, 0.7)
        a.heading = this.betterWay(a, population, rng)
        if (rng.next() < hop) a.hop = 0
      }
    }
    if (a.walking) this.advance(a, a.speed * dt, dt)
  }

  /** De unos cuantos rumbos parecidos al que lleva, el que va hacia donde el motor tiene más animales. */
  private betterWay(a: Animal, population: readonly number[], rng: Rng): number {
    let best = a.heading, most = -1
    for (let k = 0; k < 4; k++) {
      const heading = a.heading + rng.range(-1.3, 1.3) * (k + 1) * 0.6
      const n = population[this.cellOf(a.x + Math.sin(heading) * 0.3, a.z + Math.cos(heading) * 0.3)]! * rng.range(0.5, 1)
      if (n > most) {
        most = n
        best = heading
      }
    }
    return best
  }

  private advance(a: Animal, distance: number, dt: number): void {
    const { surface } = this.ground!
    a.heading += a.turn * dt
    const px = a.x + Math.sin(a.heading) * PROBE, pz = a.z + Math.cos(a.heading) * PROBE
    if (!this.isFree(px, pz) || Math.abs(surface(px, pz) - a.y) > MAX_STEP) {
      a.heading += (a.turn < 0 ? -1 : 1) * 5 * dt
      return
    }
    a.x += Math.sin(a.heading) * distance
    a.z += Math.cos(a.heading) * distance
    a.y = surface(a.x, a.z)
    a.gait += (distance / a.length) * 9
  }

  private draw({ surface }: Ground): void {
    const e = 0.025
    this.animals.forEach((a, i) => {
      up.set(surface(a.x - e, a.z) - surface(a.x + e, a.z), 2 * e, surface(a.x, a.z - e) - surface(a.x, a.z + e)).normalize()
      ahead.set(Math.sin(a.heading), 0, Math.cos(a.heading))
      ahead.addScaledVector(up, -ahead.dot(up)).normalize()
      side.crossVectors(up, ahead)
      const s = a.length * a.shown
      matrix.makeBasis(side, up, ahead).scale(ahead.set(s, s, s))
      const air = a.hop >= 0 ? 4 * a.hop * (1 - a.hop) * HOP_HEIGHT : 0
      matrix.setPosition(a.x, a.y + 0.002 + air, a.z)
      this.mesh.setMatrixAt(i, matrix)
      this.gait.setX(i, a.gait)
    })
    this.mesh.count = this.animals.length
    this.mesh.visible = this.animals.length > 0
    if (!this.mesh.visible) return
    this.mesh.instanceMatrix.needsUpdate = true
    this.gait.needsUpdate = true
  }
}

/** Cutícula: semimate, con las placas algo más oscuras en el borde y el vientre a la sombra. */
function chitin(id: FaunaId): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ roughness: id === 'isopods' ? 0.48 : 0.62, side: DoubleSide })
  const plates = id === 'isopods' ? '11.0' : '6.0'
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aLimb;\nattribute float aGait;\nvarying vec3 vBody;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vBody = vec3(uv, step(0.5, aLimb));
transformed.z += vBody.z * sin(aGait + aLimb) * 0.05;
transformed.y += vBody.z * max(0.0, cos(aGait + aLimb)) * 0.02;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBody;')
      .replace('#include <color_fragment>', `#include <color_fragment>
float plate = fract(vBody.y * ${plates});
float rim = abs(vBody.x - 0.5) * 2.0;
diffuseColor.rgb *= mix(0.72, 1.08, smoothstep(0.0, 0.45, plate)) * mix(1.0, 0.7, smoothstep(0.55, 1.0, rim));
diffuseColor.rgb *= mix(1.0, 0.75, vBody.z);`)
  }
  m.customProgramCacheKey = () => `fauna-${id}`
  m.name = `fauna-${id}`
  return m
}
