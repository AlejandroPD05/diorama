import { useMemo } from 'react'
import { DEFAULT_ENVIRONMENT } from '@/domain/demo'
import type { EnvironmentSettings } from '@/domain/types'
import { daylightAt } from '@/ecology/daylight'
import { MINUTES_PER_DAY } from '@/ecology/types'
import { SPEEDS } from '@/state/clock'
import { hasSheet, useLayout } from '@/state/layout'
import { useStudio } from '@/state/studio'
import { clockTime, dayNumber } from './format'
import { Icon } from './Icon'

/** Cinta de 24 h con la luz real que recibe el recipiente según el fotoperiodo y la intensidad. */
function DayRibbon({ minutes, environment }: { minutes: number; environment: EnvironmentSettings }) {
  const path = useMemo(() => {
    const points = Array.from({ length: 97 }, (_, i) => {
      const l = daylightAt((i / 96) * (MINUTES_PER_DAY - 0.001), environment)
      return `${i},${(20 - (l / 1.5) * 18).toFixed(2)}`
    })
    return `M0,20 L${points.join(' L')} L96,20 Z`
  }, [environment])
  return (
    <svg viewBox="0 0 96 20" preserveAspectRatio="none" className="h-6 w-full" aria-hidden="true">
      <path d={path} className="fill-sage" />
      <path d="M0 19.5H96" className="stroke-muted" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <path d={`M${((minutes % MINUTES_PER_DAY) / MINUTES_PER_DAY) * 96} 0V20`} className="stroke-ink" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

const skipButton = 'h-10 rounded-md border border-line px-3 font-medium whitespace-nowrap hover:border-muted active:translate-y-px'

const bar = 'pointer-events-auto flex w-full shrink-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-panel px-3 py-2 studio:absolute studio:inset-x-4 studio:bottom-4 studio:z-10 studio:mx-auto studio:w-auto studio:max-w-[860px] studio:gap-x-5 studio:px-4 studio:py-3'

/** En el modo creativo no hay tiempo que manejar, solo la hora a la que se mira. */
function LightBar() {
  const sheet = useLayout(hasSheet)
  const hour = useStudio((s) => s.viewHour)
  const setHour = useStudio((s) => s.setViewHour)
  const minutes = useStudio((s) => s.snapshot.minutes)
  return (
    <section data-chrome="bottom" aria-label="Luz de la escena" className={`${bar} ${sheet ? 'short:hidden' : ''}`}>
      <Icon name="sun" />
      <div className="min-w-24">
        <p className="tabular text-[22px] leading-none font-bold">{clockTime(hour * 60)}</p>
        <p className="mt-1 text-muted">Luz de la escena</p>
      </div>
      <div className="min-w-32 grow">
        <DayRibbon minutes={hour * 60} environment={DEFAULT_ENVIRONMENT} />
        <input type="range" aria-label="Hora de la luz" aria-valuetext={clockTime(hour * 60)} min={0} max={23.75} step={0.25} value={hour} onChange={(e) => setHour(Number(e.target.value))} />
      </div>
      <p className="text-[15px] text-muted sm:max-w-52">El ecosistema está detenido en el día {dayNumber(minutes)}.</p>
    </section>
  )
}

export function TimeBar({ onOpenHistory }: { onOpenHistory: () => void }) {
  const creative = useStudio((s) => s.mode === 'creative')
  return creative ? <LightBar /> : <ClockBar onOpenHistory={onOpenHistory} />
}

function ClockBar({ onOpenHistory }: { onOpenHistory: () => void }) {
  const sheet = useLayout(hasSheet)
  const minutes = useStudio((s) => s.snapshot.minutes)
  const environment = useStudio((s) => s.design.environment)
  const queued = useStudio((s) => s.snapshot.queuedMinutes)
  const paused = useStudio((s) => s.paused)
  const speed = useStudio((s) => s.speed)
  const setPaused = useStudio((s) => s.setPaused)
  const setSpeed = useStudio((s) => s.setSpeed)
  const skipDays = useStudio((s) => s.skipDays)
  return (
    <section data-chrome="bottom" aria-label="Tiempo" className={`${bar} ${sheet ? 'short:hidden' : ''}`}>
      <button type="button" onClick={() => setPaused(!paused)} aria-label={paused ? 'Reanudar' : 'Pausar'}
        className="grid size-11 place-items-center rounded-full bg-forest text-on-forest hover:opacity-90 active:translate-y-px">
        <Icon name={paused ? 'play' : 'pause'} />
      </button>
      <div className="min-w-24">
        <p className="tabular text-[22px] leading-none font-bold">{clockTime(minutes)}</p>
        <p className="tabular mt-1 text-muted">Día {dayNumber(minutes)}</p>
      </div>
      <div className="min-w-16 grow sm:min-w-32"><DayRibbon minutes={minutes} environment={environment} /></div>
      <div role="group" aria-label="Velocidad" className="flex max-sm:order-1 max-sm:grow">
        {SPEEDS.map((s) => (
          <button key={s} type="button" aria-pressed={speed === s} onClick={() => setSpeed(s)}
            className={`tabular h-10 rounded-md px-2.5 font-medium ${speed === s ? 'bg-ink text-paper' : 'text-muted hover:text-ink'}`}>
            {s}×
          </button>
        ))}
      </div>
      <div className="flex gap-2 max-sm:order-1">
        <button type="button" className={skipButton} onClick={() => skipDays(1)}>+1 día</button>
        <button type="button" className={skipButton} onClick={() => skipDays(7)}>+7 días</button>
      </div>
      <button type="button" onClick={onOpenHistory} className="flex h-10 items-center gap-2 rounded-md px-3 font-medium hover:bg-line"><Icon name="chart" /> <span className="max-studio:sr-only">Historial</span></button>
      <p role="status" className="sr-only">{queued > 0 ? 'Avanzando la simulación' : ''}</p>
    </section>
  )
}
