import { STEP_MINUTES } from '@/ecology/types'
import { PROJECT_SPEEDS } from '@/persistence/project'

export const SPEEDS = PROJECT_SPEEDS
export type Speed = (typeof SPEEDS)[number]

/** A 1x, un segundo real son dos minutos simulados: un día dura 12 minutos; a 100x, 7,2 s. */
export const SIM_MINUTES_PER_SECOND = 2

interface ClockOptions {
  /** Presupuesto de cálculo por fotograma (ms). Lo que no cabe se pospone, no se pierde. */
  budgetMs?: number
  now?: () => number
}

/**
 * Convierte tiempo real en pasos fijos de simulación. No conoce ni el motor ni el renderizado:
 * el resultado ecológico depende de cuántos pasos se dan, nunca de los FPS.
 */
export class SimulationClock {
  speed: Speed = 1
  paused = false
  /** Minutos simulados acumulados que aún no completan un paso o esperan presupuesto. */
  private carry = 0
  /** Minutos pedidos con «avanzar días»; corren aunque el reloj esté en pausa. */
  private queued = 0
  private readonly budgetMs: number
  private readonly now: () => number

  constructor({ budgetMs = 7, now = () => performance.now() }: ClockOptions = {}) {
    this.budgetMs = budgetMs
    this.now = now
  }

  get queuedMinutes() {
    return this.queued
  }

  skip(minutes: number) {
    this.queued += Math.max(0, Math.round(minutes / STEP_MINUTES)) * STEP_MINUTES
  }

  /** Renuncia a lo pedido. */
  cancelSkip() {
    this.queued = 0
  }

  reset() {
    this.carry = 0
    this.queued = 0
  }

  /** Ejecuta los pasos que toquen y devuelve cuántos ha dado. */
  tick(dtSeconds: number, step: () => void): number {
    // Tras una pestaña suspendida no se intenta recuperar el tiempo perdido.
    const dt = Math.min(Math.max(dtSeconds, 0), 0.25)
    // Durante un salto el reloj no acumula nada por su cuenta: se avanza lo pedido, ni un paso más.
    if (!this.paused && !this.queued) this.carry += dt * SIM_MINUTES_PER_SECOND * this.speed
    const start = this.now()
    let steps = 0
    // Margen contra el error de coma flotante al sumar muchos dt pequeños.
    while (this.carry >= STEP_MINUTES - 1e-6 || this.queued > 0) {
      step()
      steps++
      if (this.queued > 0) this.queued -= STEP_MINUTES
      else this.carry = Math.max(0, this.carry - STEP_MINUTES)
      if (this.now() - start >= this.budgetMs) break
    }
    return steps
  }
}
