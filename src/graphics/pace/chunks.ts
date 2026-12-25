/** Parte de una imagen: una malla entera o, si llena mucha pantalla con pocos triángulos, una franja de ella. */
export interface Chunk<T> {
  item: T
  /** Coste estimado (ms). */
  cost: number
  /** Franja horizontal que dibuja, de 0 a 1; `null` si es la malla entera. */
  band: readonly [number, number] | null
}

/** Coste de dibujar con el procesador, medido en un Ryzen 9 3900X; `Pacer` lo ajusta a cada equipo. */
const MS_PER_TRIANGLE = 0.00015
const MS_PER_PIXEL = 0.00012

/** Trozos de hasta `budget`. Cada franja vuelve a pagar todos los triángulos, así que las mallas densas se parten menos. */
export function split<T>(item: T, triangles: number, pixels: number, budget: number): Chunk<T>[] {
  const fixed = triangles * MS_PER_TRIANGLE
  const fill = pixels * MS_PER_PIXEL
  const n = Math.max(1, Math.ceil(fill / Math.max(budget - fixed, fixed * 1.5)))
  if (n === 1) return [{ item, cost: fixed + fill, band: null }]
  return Array.from({ length: n }, (_, i) => ({ item, cost: fixed + fill / n, band: [i / n, (i + 1) / n] as const }))
}

/** Saca de la cola lo que cabe en un turno: al menos un trozo, y las franjas siempre solas. */
export function take<T>(queue: Chunk<T>[], budget: number): Chunk<T>[] {
  const out: Chunk<T>[] = []
  let left = budget
  while (queue.length) {
    const next = queue[0]!
    if (out.length && (next.cost > left || next.band || out[0]!.band)) break
    out.push(queue.shift()!)
    left -= next.cost
  }
  return out
}

/** Aprende cuánto trabajo cabe en un turno a partir de lo que tardan los anteriores. */
export class Pacer {
  private speed = 1

  budget(target: number): number {
    return target * this.speed
  }

  learn(cost: number, target: number): void {
    if (cost > target * 1.4) this.speed = Math.max(0.15, this.speed * 0.85)
    else if (cost < target * 0.9) this.speed = Math.min(4, this.speed * 1.08)
  }
}
