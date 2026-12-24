import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, Sphere, Vector3, type Material } from 'three'

const RINGS = 11
const SECTORS = 40
export const MAT_VERTICES = 1 + RINGS * SECTORS
const MAT_INDICES = SECTORS * 3 + (RINGS - 1) * SECTORS * 6

/** Destino en CPU del cojín de un musgo: posición y tono (amarillo, marrón, penumbra) por vértice. */
export class MossMatWriter {
  used = false
  readonly positions = new Float32Array(MAT_VERTICES * 3)
  readonly tones = new Float32Array(MAT_VERTICES * 3)

  static readonly rings = RINGS
  static readonly sectors = SECTORS

  set(index: number, x: number, y: number, z: number, yellow: number, brown: number, light: number): void {
    this.positions.set([x, y, z], index * 3)
    this.tones.set([yellow, brown, light], index * 3)
  }
}

/** Todos los cojines en una sola malla: cada musgo ocupa un bloque fijo de vértices. */
export class MossMatPool {
  readonly mesh: Mesh
  private readonly blocks = new Map<string, number>()
  private free: number[] = []
  private capacity = 0
  private readonly normal = new Float32Array(MAT_VERTICES * 3)

  constructor(material: Material) {
    this.mesh = new Mesh(new BufferGeometry(), material)
    this.mesh.name = 'moss-mat'
    this.mesh.frustumCulled = false
    this.mesh.receiveShadow = true
    this.mesh.raycast = () => undefined
    this.grow(8)
  }

  set(id: string, w: MossMatWriter): void {
    let block = this.blocks.get(id)
    if (block === undefined) {
      if (!this.free.length) this.grow(this.capacity * 2)
      block = this.free.shift()!
      this.blocks.set(id, block)
      this.mesh.visible = true
    }
    this.computeNormals(w.positions)
    this.upload('position', block, w.positions)
    this.upload('normal', block, this.normal)
    this.upload('aMatTone', block, w.tones)
  }

  remove(id: string): void {
    const block = this.blocks.get(id)
    if (block === undefined) return
    this.blocks.delete(id)
    this.free.push(block)
    this.upload('position', block, new Float32Array(MAT_VERTICES * 3))
    this.mesh.visible = this.blocks.size > 0
  }

  dispose(): void {
    this.mesh.geometry.dispose()
  }

  private upload(name: string, block: number, data: Float32Array): void {
    const a = this.mesh.geometry.getAttribute(name) as BufferAttribute
    const from = block * MAT_VERTICES * 3
    ;(a.array as Float32Array).set(data, from)
    a.addUpdateRange(from, data.length)
    a.needsUpdate = true
  }

  private grow(capacity: number): void {
    const old = this.mesh.geometry
    const g = new BufferGeometry()
    for (const name of ['position', 'normal', 'aMatTone']) {
      const data = new Float32Array(capacity * MAT_VERTICES * 3)
      const previous = old.getAttribute(name) as BufferAttribute | undefined
      if (previous) data.set(previous.array as Float32Array)
      const a = new BufferAttribute(data, 3)
      a.setUsage(DynamicDrawUsage)
      g.setAttribute(name, a)
    }
    const index = new Uint32Array(capacity * MAT_INDICES)
    let o = 0
    for (let b = 0; b < capacity; b++) {
      const base = b * MAT_VERTICES
      const at = (ring: number, s: number) => base + 1 + ring * SECTORS + (s % SECTORS)
      for (let s = 0; s < SECTORS; s++) {
        index[o++] = base; index[o++] = at(0, s + 1); index[o++] = at(0, s)
      }
      for (let r = 0; r < RINGS - 1; r++) {
        for (let s = 0; s < SECTORS; s++) {
          const i = at(r, s), j = at(r, s + 1), k = at(r + 1, s + 1), l = at(r + 1, s)
          index[o++] = i; index[o++] = j; index[o++] = k
          index[o++] = i; index[o++] = k; index[o++] = l
        }
      }
    }
    g.setIndex(new BufferAttribute(index, 1))
    g.boundingSphere = new Sphere(new Vector3(0, 1, 0), 4)
    for (let b = this.capacity; b < capacity; b++) this.free.push(b)
    this.capacity = capacity
    this.mesh.geometry = g
    old.dispose()
  }

  private computeNormals(p: Float32Array): void {
    const n = this.normal
    n.fill(0)
    const add = (a: number, b: number, c: number) => {
      const ax = p[a * 3]!, ay = p[a * 3 + 1]!, az = p[a * 3 + 2]!
      const ux = p[b * 3]! - ax, uy = p[b * 3 + 1]! - ay, uz = p[b * 3 + 2]! - az
      const vx = p[c * 3]! - ax, vy = p[c * 3 + 1]! - ay, vz = p[c * 3 + 2]! - az
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx
      for (const i of [a, b, c]) {
        n[i * 3]! += x
        n[i * 3 + 1]! += y
        n[i * 3 + 2]! += z
      }
    }
    const at = (ring: number, s: number) => 1 + ring * SECTORS + (s % SECTORS)
    for (let s = 0; s < SECTORS; s++) add(0, at(0, s + 1), at(0, s))
    for (let r = 0; r < RINGS - 1; r++) {
      for (let s = 0; s < SECTORS; s++) {
        add(at(r, s), at(r, s + 1), at(r + 1, s + 1))
        add(at(r, s), at(r + 1, s + 1), at(r + 1, s))
      }
    }
    for (let i = 0; i < n.length; i += 3) {
      const l = Math.hypot(n[i]!, n[i + 1]!, n[i + 2]!) || 1
      n[i]! /= l
      n[i + 1]! /= l
      n[i + 2]! /= l
    }
  }
}
