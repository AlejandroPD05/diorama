import type { DioramaDesign } from '@/domain/types'
import { addEffects, type StoreEffect } from '@/ecology'

const LIMIT = 100
/** Prefijo de los gestos con principio y fin propios (arrastres): se unen aunque el usuario se detenga. */
export const GESTURE = 'gesto:'
/** Pausa que separa dos cambios seguidos sobre la misma propiedad (ms). */
const COALESCE_MS = 700

export interface Step {
  design: DioramaDesign
  /** Lo que hizo a los depósitos el paso que se deshace al volver a este diseño. */
  effect: StoreEffect | null
}

/**
 * Pila de diseños para deshacer. Guarda referencias: los diseños son inmutables y comparten lo que no cambia.
 * El ambiente no forma parte del historial, porque deshacer una planta no debe mover la calefacción.
 */
export class DesignHistory {
  private past: Step[] = []
  private future: Step[] = []
  /** Paso al que pertenece el próximo efecto que se anote. */
  private latest: Step | null = null
  private lastKey: string | null = null
  private lastTime = 0

  get canUndo() {
    return this.past.length > 0
  }
  get canRedo() {
    return this.future.length > 0
  }

  private continues(key: string | null, now: number) {
    return key !== null && key === this.lastKey && (key.startsWith(GESTURE) || now - this.lastTime < COALESCE_MS)
  }

  /** `key` une en un solo paso los cambios continuos: arrastrar un control no llena el historial. */
  record(before: DioramaDesign, key: string | null, now: number) {
    this.future = []
    const same = this.continues(key, now)
    this.lastKey = key
    this.lastTime = now
    if (same) return
    this.latest = { design: before, effect: null }
    this.past.push(this.latest)
    if (this.past.length > LIMIT) this.past.shift()
  }

  /** Diseño del que partió el paso que continuaría `key`; null si empezaría uno nuevo. */
  baseOf(key: string | null, now: number): DioramaDesign | null {
    return this.continues(key, now) ? (this.past.at(-1)?.design ?? null) : null
  }

  /** Suma al último paso, o al último viaje, lo que ha cambiado en los depósitos. */
  noteEffect(effect: StoreEffect) {
    if (this.latest) this.latest.effect = this.latest.effect ? addEffects(this.latest.effect, effect) : effect
  }

  undo(current: DioramaDesign): Step | null {
    return this.travel(this.past, this.future, current)
  }
  redo(current: DioramaDesign): Step | null {
    return this.travel(this.future, this.past, current)
  }

  clear() {
    this.past = []
    this.future = []
    this.latest = null
    this.lastKey = null
  }

  private travel(from: Step[], to: Step[], current: DioramaDesign): Step | null {
    const target = from.pop()
    if (!target) return null
    this.latest = { design: current, effect: null }
    to.push(this.latest)
    this.lastKey = null
    return { ...target, design: { ...target.design, environment: current.environment } }
  }
}
