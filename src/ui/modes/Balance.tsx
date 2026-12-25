import { useStudio } from '@/state/studio'
import { Icon } from '../Icon'
import { CAUSE_NAME, milestoneProgress, milestones, nextMilestone, streakLabel } from './streak'

/** Marcas de equilibrio: las superadas llevan una señal además del color. */
function Milestones({ best }: { best: number }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span id="marcas" className="text-muted">Marcas (días)</span>
      <ol aria-labelledby="marcas" className="tabular flex gap-2.5">
        {milestones(best).map(({ days, reached }) => (
          <li key={days} data-reached={reached} className={reached ? 'flex items-center gap-0.5 font-bold' : 'text-muted'}>
            {reached && <Icon name="check" className="size-3.5" />}{days}{reached && <span className="sr-only">, superada</span>}
          </li>
        ))}
      </ol>
    </div>
  )
}

/** El objetivo del modo ecosistema: cuánto lleva el terrario valiéndose por sí mismo. */
export function Balance() {
  const { balance, breaker } = useStudio((s) => s.snapshot)
  const next = nextMilestone(balance.hours)
  const left = next && Math.ceil(next - balance.hours / 24)
  return (
    <div className="grid gap-2">
      <p className="tabular text-[22px] leading-tight font-bold">{breaker ? 'Sin equilibrio' : streakLabel(balance.hours)}</p>
      {!breaker && (
        <div className="h-1.5 rounded-full bg-line" aria-hidden="true">
          <div className="h-full rounded-full bg-forest" style={{ width: `${milestoneProgress(balance.hours) * 100}%` }} />
        </div>
      )}
      <p className="text-[15px] text-muted">
        {breaker ? <>Lo impide: <span className="font-bold text-ink">{CAUSE_NAME[breaker]}</span>.</> : next ? `${left === 1 ? 'Queda 1 día' : `Quedan ${left} días`} para la marca de ${next}.` : 'Has superado todas las marcas.'}
        {balance.best >= 24 && ` Tu mejor racha: ${streakLabel(balance.best)}.`}
      </p>
      <Milestones best={balance.best} />
      <p className="text-[14px] text-muted">Hay equilibrio con las plantas sanas y sin problemas importantes.</p>
    </div>
  )
}
