import { DataTexture, LinearFilter, RGBAFormat, UnsignedByteType } from 'three'
import { clamp01 } from '@/core/math'
import { GRID_SIZE, type EcoCells } from '@/ecology/types'

const N = GRID_SIZE
const UPDATE_INTERVAL = 0.25
/** Materia orgánica por dm² a la que el tinte llega a la mitad. */
const ORGANIC_HALF = 1.6

/**
 * Lleva la rejilla ecológica a la GPU: r = saturación de agua, g = materia orgánica, b = hongos.
 * Se refresca como mucho cuatro veces por segundo y suaviza los saltos.
 */
export class EcoField {
  readonly texture: DataTexture
  private readonly bytes = new Uint8Array(N * N * 4)
  private readonly value = new Float32Array(N * N * 3)
  private readonly goal = new Float32Array(N * N * 3)
  private readonly known = new Uint8Array(N * N)
  private elapsed = Infinity
  private primed = false

  constructor() {
    this.texture = new DataTexture(this.bytes, N, N, RGBAFormat, UnsignedByteType)
    this.texture.magFilter = LinearFilter
    this.texture.minFilter = LinearFilter
  }

  update(cells: EcoCells, cellArea: number, dt: number): void {
    this.elapsed += dt
    if (this.elapsed < UPDATE_INTERVAL) return
    this.elapsed = 0
    this.readCells(cells, cellArea)
    const k = this.primed ? 0.45 : 1
    this.primed = true
    let changed = false
    for (let i = 0; i < N * N; i++) {
      for (let c = 0; c < 3; c++) {
        const j = i * 3 + c
        this.value[j]! += (this.goal[j]! - this.value[j]!) * k
        const byte = Math.round(this.value[j]! * 255)
        if (this.bytes[i * 4 + c] !== byte) {
          this.bytes[i * 4 + c] = byte
          changed = true
        }
      }
    }
    if (changed) this.texture.needsUpdate = true
  }

  /** Lee las celdas activas y extiende sus valores hacia fuera, para que el borde no se vea seco. */
  private readCells(cells: EcoCells, cellArea: number): void {
    for (let i = 0; i < N * N; i++) {
      const on = cells.active[i] ? 1 : 0
      this.known[i] = on
      if (!on) continue
      const capacity = cells.soilCapacity[i] ?? 0
      const organic = Math.max(0, cells.organic[i] ?? 0) / cellArea
      this.goal[i * 3] = capacity > 1e-9 ? clamp01((cells.soilWater[i] ?? 0) / capacity) : 0
      this.goal[i * 3 + 1] = organic / (organic + ORGANIC_HALF)
      this.goal[i * 3 + 2] = clamp01(cells.fungi[i] ?? 0)
    }
    for (let pass = 2; pass < 6; pass++) {
      for (let i = 0; i < N * N; i++) {
        if (this.known[i]) continue
        const x = i % N
        const z = (i - x) / N
        let weight = 0
        let a = 0
        let b = 0
        let c = 0
        for (let dz = -1; dz <= 1; dz++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx
            const nz = z + dz
            if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue
            const j = nz * N + nx
            const mark = this.known[j]!
            if (!mark || mark === pass) continue
            weight++
            a += this.goal[j * 3]!
            b += this.goal[j * 3 + 1]!
            c += this.goal[j * 3 + 2]!
          }
        }
        if (!weight) continue
        this.goal[i * 3] = a / weight
        this.goal[i * 3 + 1] = b / weight
        this.goal[i * 3 + 2] = c / weight
        this.known[i] = pass
      }
    }
  }
}
