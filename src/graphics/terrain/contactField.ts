import { DataTexture, LinearFilter, RedFormat, UnsignedByteType } from 'three'
import { smoothstep } from '@/core/math'
import { coreOf, elementBounds } from '@/domain/extent'
import { isPlant, type DioramaDesign } from '@/domain/types'
import type { EcoState } from '@/ecology/types'

const N = 192
const UPDATE_INTERVAL = 0.5

/** Oclusión del suelo junto a lo que se apoya en él: piedras y maderas la dan intensa y corta; las copas, tenue y amplia. */
export class ContactField {
  readonly texture: DataTexture
  private readonly bytes = new Uint8Array(N * N).fill(255)
  private signature = ''
  private elapsed = 0
  private design: DioramaDesign | null = null

  constructor() {
    this.texture = new DataTexture(this.bytes, N, N, RedFormat, UnsignedByteType)
    this.texture.magFilter = LinearFilter
    this.texture.minFilter = LinearFilter
    this.texture.unpackAlignment = 1
    this.texture.needsUpdate = true
  }

  update(design: DioramaDesign, halfExtent: number, eco: EcoState, dt: number): void {
    this.elapsed += dt
    // Lo que se edita se nota en el acto; el crecimiento puede esperar.
    if (design === this.design && this.elapsed < UPDATE_INTERVAL) return
    this.elapsed = 0
    this.design = design
    const { elements } = design
    const solid = elements.filter((e) => e.category !== 'water')
    const signature = halfExtent + solid.map((e) => [e.id, e.x, e.z, e.scale, e.yOffset, e.rotation[1], eco.plants[e.id]?.size.toFixed(2), eco.plants[e.id]?.spread.toFixed(2)].join()).join('|')
    if (signature === this.signature) return
    this.signature = signature
    this.bytes.fill(255)
    for (const e of solid) {
      const core = coreOf(e)
      const bounds = elementBounds(e, eco.plants[e.id])
      if (isPlant(e)) this.shade(halfExtent, e.x, e.z, 0, 0, 0, bounds.radius, e.category === 'moss' ? 0.12 : 0.3)
      else {
        // Lo que se levanta del suelo deja de tocarlo.
        const strength = 0.72 * (1 - smoothstep(0.05, 0.4, e.yOffset))
        const inner = core.radius * 0.75
        this.shade(halfExtent, e.x, e.z, Math.cos(e.rotation[1]) * core.half, -Math.sin(e.rotation[1]) * core.half, inner, inner + 0.12 + bounds.height * 0.45, strength)
      }
    }
    this.texture.needsUpdate = true
  }

  /** Oscurece alrededor del segmento ±(ax, az): del todo hasta `inner` y nada desde `outer`. */
  private shade(half: number, x: number, z: number, ax: number, az: number, inner: number, outer: number, strength: number): void {
    const cell = (2 * half) / N
    const at = (v: number) => (v + half) / cell - 0.5
    const [i0, i1] = [Math.max(0, Math.floor(at(x - Math.abs(ax) - outer))), Math.min(N - 1, Math.ceil(at(x + Math.abs(ax) + outer)))]
    const [j0, j1] = [Math.max(0, Math.floor(at(z - Math.abs(az) - outer))), Math.min(N - 1, Math.ceil(at(z + Math.abs(az) + outer)))]
    const length2 = ax * ax + az * az
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const dx = (i + 0.5) * cell - half - x
        const dz = (j + 0.5) * cell - half - z
        const t = length2 > 0 ? Math.max(-1, Math.min(1, (dx * ax + dz * az) / length2)) : 0
        const d = Math.hypot(dx - ax * t, dz - az * t)
        if (d >= outer) continue
        const o = j * N + i
        this.bytes[o] = Math.round(this.bytes[o]! * (1 - strength * (1 - smoothstep(inner, outer, d))))
      }
    }
  }
}
