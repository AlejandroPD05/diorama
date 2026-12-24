import { clamp01, smoothstep } from '@/core/math'
import { YOUNG_PLANT_SIZE } from '@/domain/extent'
import type { PlantState } from '@/ecology/types'

/** Estado suavizado que decide el aspecto. Se separa del motor para que los cambios bruscos no salten. */
export interface VisualState {
  size: number
  hydration: number
  health: number
  /** 0 viva, 1 muerta (transición). */
  dead: number
  daysDead: number
  spread: number
}

/** Aspecto de una planta recién colocada que aún no existe en el motor. */
export const DEFAULT_VISUAL: VisualState = { size: YOUNG_PLANT_SIZE, hydration: 0.95, health: 0.95, dead: 0, daysDead: 0, spread: 0 }

export function visualTarget(state: PlantState | undefined, out: VisualState): VisualState {
  if (!state) return Object.assign(out, DEFAULT_VISUAL)
  out.size = clamp01(state.size)
  out.hydration = clamp01(state.hydration)
  out.health = clamp01(state.health)
  out.dead = state.alive ? 0 : 1
  out.daysDead = state.daysDead
  out.spread = Math.max(0, state.spread)
  return out
}

/** Diferencia ponderada: por debajo de 1 el cambio no se aprecia y no merece reconstruir la planta. */
export function visualDelta(a: VisualState, b: VisualState): number {
  return Math.max(
    Math.abs(a.size - b.size) / 0.004, Math.abs(a.hydration - b.hydration) / 0.012, Math.abs(a.health - b.health) / 0.012,
    Math.abs(a.dead - b.dead) / 0.02, Math.abs(Math.min(a.daysDead, 40) - Math.min(b.daysDead, 40)) / 0.25, Math.abs(a.spread - b.spread) / 0.004,
  )
}

export function approach(current: VisualState, target: VisualState, dt: number): void {
  const k = 1 - Math.exp(-dt / 0.45)
  current.size += (target.size - current.size) * k
  current.hydration += (target.hydration - current.hydration) * k
  current.health += (target.health - current.health) * k
  current.dead += (target.dead - current.dead) * k
  current.daysDead += (target.daysDead - current.daysDead) * k
  current.spread += (target.spread - current.spread) * k
}

/** Síntomas derivados que comparten todas las especies. */
export interface Vigor {
  /** Pérdida de turgencia 0–1. */
  wilt: number
  yellow: number
  brown: number
  /** Fracción de hojas caídas. */
  loss: number
  /** Colapso posterior a la muerte 0–1. */
  collapse: number
}

export function vigorOf(v: VisualState): Vigor {
  const collapse = v.dead * (1 - Math.exp(-v.daysDead / 9))
  return {
    wilt: Math.max(1 - smoothstep(0.12, 0.62, v.hydration), v.dead * 0.85),
    yellow: Math.max(1 - smoothstep(0.3, 0.86, v.health), v.dead),
    brown: Math.max((1 - smoothstep(0, 0.42, v.health)) * 0.75, v.dead * (0.55 + 0.45 * collapse)),
    loss: Math.min(0.85, (1 - smoothstep(0.06, 0.6, v.health)) * 0.5 + collapse * 0.45),
    collapse,
  }
}
