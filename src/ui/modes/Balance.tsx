import { useStudio } from '@/state/studio'
import { CAUSE_NAME, nextMilestone, streakLabel } from './streak'

/** El objetivo del modo ecosistema: cuánto lleva el terrario valiéndose por sí mismo. */
export function Balance() {
  const { balance, breaker } = useStudio((s) => s.snapshot)
  const next = nextMilestone(balance.hours)
  const goal = next ?? 365
  const left = Math.ceil(goal - balance.hours / 24)
  return (
    <div className="grid gap-2">
      <p className="tabular text-[22px] leading-tight font-bold">{breaker ? 'Sin equilibrio' : streakLabel(balance.hours)}</p>
      {!breaker && (
        <div className="h-1.5 rounded-full bg-line" aria-hidden="true">
          <div className="h-full rounded-full bg-forest" style={{ width: `${Math.min(1, balance.hours / 24 / goal) * 100}%` }} />
        </div>
      )}
      <p className="text-[15px] text-muted">
        {breaker ? <>Lo impide: <span className="font-bold text-ink">{CAUSE_NAME[breaker]}</span>.</> : next ? `${left === 1 ? 'Queda 1 día' : `Quedan ${left} días`} para la marca de ${next}.` : 'Has superado todas las marcas.'}
        {balance.best >= 24 && ` Tu mejor racha: ${streakLabel(balance.best)}.`}
      </p>
      <p className="text-[14px] text-muted">Hay equilibrio con las plantas sanas y sin problemas importantes.</p>
    </div>
  )
}
