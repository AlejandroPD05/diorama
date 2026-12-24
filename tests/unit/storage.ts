/** Almacenamiento en memoria con cuota opcional, para probar el guardado sin navegador. */
export class MemoryStorage implements Storage {
  private readonly items = new Map<string, string>()
  quota = Infinity
  get length() {
    return this.items.size
  }
  key(i: number) {
    return [...this.items.keys()][i] ?? null
  }
  getItem(k: string) {
    return this.items.get(k) ?? null
  }
  setItem(k: string, v: string) {
    const used = [...this.items].reduce((n, [key, value]) => n + (key === k ? 0 : value.length), 0)
    if (used + v.length > this.quota) throw new DOMException('lleno', 'QuotaExceededError')
    this.items.set(k, v)
  }
  removeItem(k: string) {
    this.items.delete(k)
  }
  clear() {
    this.items.clear()
  }
}
