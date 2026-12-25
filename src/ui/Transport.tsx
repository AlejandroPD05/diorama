import { SPEEDS } from '@/state/clock'
import { useSkip } from '@/state/skip'
import { useStudio } from '@/state/studio'
import { Icon } from './Icon'

/** Pausa, reanuda o, durante un avance de días, lo detiene. */
export function PlayButton() {
  const skipping = useSkip((s) => s.target !== null)
  const paused = useStudio((s) => s.paused)
  const togglePlay = useStudio((s) => s.togglePlay)
  return (
    <button type="button" onClick={togglePlay} aria-label={skipping ? 'Detener el avance' : paused ? 'Reanudar' : 'Pausar'}
      className="grid size-11 shrink-0 place-items-center rounded-full bg-forest text-on-forest hover:opacity-90 active:translate-y-px">
      <Icon name={skipping ? 'stop' : paused ? 'play' : 'pause'} />
    </button>
  )
}

export function Speeds({ className = '' }: { className?: string }) {
  const speed = useStudio((s) => s.speed)
  const setSpeed = useStudio((s) => s.setSpeed)
  return (
    <div role="group" aria-label="Velocidad" className={`flex ${className}`}>
      {SPEEDS.map((s) => (
        <button key={s} type="button" aria-pressed={speed === s} onClick={() => setSpeed(s)}
          className={`tabular h-10 rounded-md px-2.5 font-medium ${speed === s ? 'bg-ink text-paper' : 'text-muted hover:text-ink'}`}>
          {s}×
        </button>
      ))}
    </div>
  )
}
