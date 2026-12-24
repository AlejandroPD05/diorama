/** Recurso compartido con recuento de referencias: se libera cuando nadie lo usa. */
export interface SharedResource<T> {
  retain(): T
  release(): void
}

export function sharedResource<T>(create: () => T, dispose: (value: T) => void): SharedResource<T> {
  let value: T | null = null
  let refs = 0
  return {
    retain() {
      value ??= create()
      refs++
      return value
    },
    release() {
      if (--refs > 0 || value === null) return
      dispose(value)
      value = null
      refs = 0
    },
  }
}

/** Caché por clave con recuento de referencias y retención de las últimas claves libres. */
export class KeyedCache<T> {
  private readonly entries = new Map<string, { value: T; refs: number }>()
  private readonly create: (key: string) => T
  private readonly destroy: (value: T) => void
  private readonly spare: number

  constructor(create: (key: string) => T, destroy: (value: T) => void, spare = 6) {
    this.create = create
    this.destroy = destroy
    this.spare = spare
  }

  retain(key: string): T {
    let e = this.entries.get(key)
    if (!e) {
      e = { value: this.create(key), refs: 0 }
      this.entries.set(key, e)
    }
    e.refs++
    return e.value
  }

  release(key: string): void {
    const e = this.entries.get(key)
    if (!e) return
    e.refs--
    const free = [...this.entries].filter(([, v]) => v.refs <= 0)
    const anyUsed = free.length < this.entries.size
    for (const [k, v] of free.slice(0, anyUsed ? Math.max(0, free.length - this.spare) : free.length)) {
      this.destroy(v.value)
      this.entries.delete(k)
    }
  }
}
