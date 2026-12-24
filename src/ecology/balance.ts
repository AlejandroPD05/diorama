import { pushEvent } from './events'
import { overallHealth } from './history'
import { BALANCE_HEALTH, BALANCE_LOSS_HOURS, BALANCE_MILESTONES } from './params'
import type { DiagnosisKind, EcoState } from './types'

/** Lo que impide ahora el equilibrio: sin plantas vivas, salud baja o un problema importante. Null si lo hay. */
export function balanceBreaker(state: EcoState): 'empty' | 'health' | DiagnosisKind | null {
  if (!Object.values(state.plants).some((p) => p.alive)) return 'empty'
  const serious = state.diagnoses.find((d) => d.severity === 'warning' || d.severity === 'critical')
  if (serious) return serious.kind
  return (overallHealth(state) ?? 0) < BALANCE_HEALTH ? 'health' : null
}

/** Cuenta horas seguidas en equilibrio. Se llama una vez por hora, con los diagnósticos ya al día. */
export function updateBalance(state: EcoState): void {
  const { balance } = state
  const breaker = balanceBreaker(state)
  if (breaker) {
    if (balance.hours >= BALANCE_LOSS_HOURS) pushEvent(state, 'balance', { stage: 'lost', days: balance.hours / 24, cause: breaker })
    balance.hours = 0
    return
  }
  balance.hours++
  if (balance.hours > balance.best) balance.best = balance.hours
  if (BALANCE_MILESTONES.some((days) => days * 24 === balance.hours)) pushEvent(state, 'balance', { stage: 'reached', days: balance.hours / 24 })
}
