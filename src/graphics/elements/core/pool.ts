import { DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Sphere, Vector3, type BufferGeometry, type Material } from 'three'

const STRIDES = [16, 4, 4, 2] as const

/** Acumulador de instancias en CPU: matriz, flexión, tono y balanceo. */
export class InstanceSink {
  count = 0
  readonly arrays: Float32Array[] = STRIDES.map((s) => new Float32Array(s * 64))

  reset(): void {
    this.count = 0
  }

  /** Reserva la siguiente instancia y devuelve su índice. */
  next(): number {
    const i = this.count++
    if (this.count * 16 > this.arrays[0]!.length) {
      STRIDES.forEach((_, k) => {
        const old = this.arrays[k]!
        const grown = new Float32Array(old.length * 2)
        grown.set(old)
        this.arrays[k] = grown
      })
    }
    return i
  }
}

interface Slot {
  start: number
  capacity: number
}

const roundUp = (n: number) => Math.ceil((n * 1.12 + 4) / 16) * 16

/**
 * Malla instanciada compartida por muchos elementos. Cada elemento ocupa un tramo contiguo: editar uno
 * solo reescribe y sube su tramo. Las instancias sobrantes quedan con matriz nula (triángulos degenerados).
 */
export class SlotPool {
  readonly mesh: InstancedMesh
  private readonly slots = new Map<string, Slot>()
  private attributes: InstancedBufferAttribute[] = []
  private capacity = 0
  private end = 0

  constructor(geometry: BufferGeometry, material: Material, options: { depth?: Material; castShadow?: boolean; receiveShadow?: boolean; name?: string }) {
    // Geometría propia: así liberar un pool no invalida los búferes de otro.
    this.mesh = new InstancedMesh(geometry.clone(), material, 0)
    this.mesh.name = options.name ?? 'flora-pool'
    this.mesh.frustumCulled = false
    // Esfera fija: evita que three recorra todas las instancias para ordenar.
    this.mesh.boundingSphere = new Sphere(new Vector3(0, 1, 0), 4)
    this.mesh.castShadow = options.castShadow ?? true
    this.mesh.receiveShadow = options.receiveShadow ?? true
    if (options.depth) this.mesh.customDepthMaterial = options.depth
    // La selección se hace contra mallas proxy; recorrer miles de instancias por movimiento de ratón no es viable.
    this.mesh.raycast = () => undefined
    this.allocate(256)
  }

  set(id: string, sink: InstanceSink): void {
    let slot = this.slots.get(id)
    if (slot && (sink.count > slot.capacity || (slot.capacity > 64 && sink.count < slot.capacity * 0.4))) {
      this.remove(id)
      slot = undefined
    }
    if (!slot) {
      if (sink.count === 0) return
      const capacity = roundUp(sink.count)
      if (this.end + capacity > this.capacity) this.compact(capacity)
      slot = { start: this.end, capacity }
      this.slots.set(id, slot)
      this.end += capacity
      this.mesh.count = this.end
    }
    this.write(slot, sink)
    this.mesh.visible = this.end > 0
  }

  remove(id: string): void {
    const slot = this.slots.get(id)
    if (!slot) return
    this.slots.delete(id)
    if (slot.start + slot.capacity === this.end) {
      this.end = Math.max(0, ...[...this.slots.values()].map((s) => s.start + s.capacity))
      this.mesh.count = this.end
      this.mesh.visible = this.end > 0
    } else {
      const matrices = this.attributes[0]!
      matrices.array.fill(0, slot.start * 16, (slot.start + slot.capacity) * 16)
      matrices.addUpdateRange(slot.start * 16, slot.capacity * 16)
      matrices.needsUpdate = true
    }
  }

  ids(): IterableIterator<string> {
    return this.slots.keys()
  }

  dispose(): void {
    this.mesh.dispose()
    this.mesh.geometry.dispose()
    this.slots.clear()
  }

  private write(slot: Slot, sink: InstanceSink): void {
    this.attributes.forEach((attribute, k) => {
      const stride = STRIDES[k]!
      const array = attribute.array as Float32Array
      const from = slot.start * stride
      array.set(sink.arrays[k]!.subarray(0, sink.count * stride), from)
      if (k === 0) array.fill(0, from + sink.count * stride, from + slot.capacity * stride)
      attribute.addUpdateRange(from, slot.capacity * stride)
      attribute.needsUpdate = true
    })
  }

  private allocate(capacity: number): void {
    const previous = this.attributes
    if (previous.length) {
      this.mesh.dispose()
      this.mesh.geometry.dispose()
    }
    this.attributes = STRIDES.map((stride) => {
      const a = new InstancedBufferAttribute(new Float32Array(capacity * stride), stride)
      a.setUsage(DynamicDrawUsage)
      return a
    })
    this.capacity = capacity
    this.mesh.instanceMatrix = this.attributes[0]!
    this.mesh.geometry.setAttribute('aBend', this.attributes[1]!)
    this.mesh.geometry.setAttribute('aTone', this.attributes[2]!)
    this.mesh.geometry.setAttribute('aSway', this.attributes[3]!)
  }

  /** Elimina huecos y garantiza sitio para `extra` instancias más. */
  private compact(extra: number): void {
    const old = this.attributes
    const used = [...this.slots.values()].reduce((s, v) => s + v.capacity, 0)
    let capacity = this.capacity
    while (capacity < used + extra) capacity *= 2
    this.allocate(capacity)
    let cursor = 0
    for (const slot of [...this.slots.values()].sort((a, b) => a.start - b.start)) {
      STRIDES.forEach((stride, k) => {
        const source = old[k]!.array as Float32Array
        ;(this.attributes[k]!.array as Float32Array).set(source.subarray(slot.start * stride, (slot.start + slot.capacity) * stride), cursor * stride)
      })
      slot.start = cursor
      cursor += slot.capacity
    }
    this.end = cursor
    this.mesh.count = cursor
  }
}
