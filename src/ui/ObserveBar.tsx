import { type MouseEvent, useEffect, useRef, useState } from 'react'
import { useSkip } from '@/state/skip'
import { useStudio } from '@/state/studio'
import { isLifeless } from './General'
import { clockTime, dayNumber } from './format'
import { Icon } from './Icon'
import { describeSkip } from './skip'
import { SoundButton } from './SoundButton'
import { PlayButton, Speeds } from './Transport'

/** Sin tocar nada durante este tiempo, los mandos dejan solo el terrario. */
const IDLE_MS = 3000
const ACTIVITY = ['pointermove', 'pointerdown', 'wheel', 'keydown', 'focusin'] as const

const icon = 'grid size-10 place-items-center rounded-md hover:bg-line'

function Clock() {
  const minutes = useStudio((s) => s.snapshot.minutes)
  return (
    <section aria-label="Tiempo" className="absolute inset-x-0 bottom-4 mx-auto flex w-fit items-center gap-3 rounded-lg bg-panel py-1.5 pr-2 pl-1.5">
      <PlayButton />
      <p className="tabular min-w-26 whitespace-nowrap"><span className="text-muted">Día {dayNumber(minutes)},</span> <span className="text-[19px] font-bold">{clockTime(minutes)}</span></p>
      <Speeds />
    </section>
  )
}

/** Por qué se ha detenido el tiempo sin que nadie lo pidiera, si ha pasado mientras se observa. */
function useStopReason(): string {
  const lifeless = useStudio((s) => isLifeless(s.snapshot.plants))
  const paused = useStudio((s) => s.paused)
  const report = useSkip((s) => s.report)
  const [before] = useState({ lifeless, report })
  if (!paused) return ''
  if (report?.stop && report !== before.report) return describeSkip(report)
  return lifeless && !before.lifeless ? 'Ha muerto la última planta y el tiempo queda en pausa.' : ''
}

/** Mandos del modo de observación. Se desvanecen, pero siguen ahí: cualquier gesto, tecla o cambio de foco los devuelve. */
export function ObserveBar({ message: shot, onPhotograph }: { message: string; onPhotograph: () => void }) {
  const creative = useStudio((s) => s.mode === 'creative')
  const setObserving = useStudio((s) => s.setObserving)
  const reason = useStopReason()
  const message = shot || reason
  const [resting, setResting] = useState(false)
  const asleep = useRef(false)
  /** El toque en curso empezó con los mandos desvanecidos: solo los devuelve, no pulsa lo que no se veía. */
  const blind = useRef(false)

  useEffect(() => {
    let timer = 0
    const rest = (now: boolean) => {
      asleep.current = now
      setResting(now)
      document.documentElement.toggleAttribute('data-resting', now)
    }
    const wake = (e?: Event) => {
      if (e?.type === 'pointerdown') blind.current = asleep.current && (e as PointerEvent).pointerType !== 'mouse'
      if (asleep.current) rest(false)
      clearTimeout(timer)
      timer = window.setTimeout(() => rest(true), IDLE_MS)
    }
    wake()
    for (const type of ACTIVITY) window.addEventListener(type, wake)
    return () => {
      clearTimeout(timer)
      for (const type of ACTIVITY) window.removeEventListener(type, wake)
      document.documentElement.removeAttribute('data-resting')
    }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const { mode, togglePlay } = useStudio.getState()
      // Sobre un botón, el espacio lo pulsa.
      if (e.key !== ' ' || e.repeat || mode === 'creative' || document.activeElement instanceof HTMLButtonElement) return
      e.preventDefault()
      togglePlay()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const guard = (e: MouseEvent) => {
    if (blind.current) e.stopPropagation()
    blind.current = false
  }

  return (
    <div data-observe onClickCapture={guard} className={`pointer-events-none absolute inset-0 z-10 text-ink transition-opacity duration-500 *:pointer-events-auto ${resting && !message ? 'opacity-0' : ''}`}>
      <div className="absolute top-4 right-5 flex items-center gap-1 rounded-lg bg-panel p-1">
        <button type="button" className={icon} onClick={onPhotograph} aria-label="Fotografiar" title="Fotografiar"><Icon name="camera" /></button>
        <SoundButton className={icon} />
        <button type="button" autoFocus onClick={() => setObserving(false)} className="h-10 rounded-md px-3 font-medium hover:bg-line">Salir (Esc)</button>
      </div>
      <p role="status" className={message ? 'absolute top-18 right-5 max-w-[min(26rem,calc(100vw-2.5rem))] rounded-lg bg-panel px-4 py-2' : 'sr-only'}>{message}</p>
      {!creative && <Clock />}
    </div>
  )
}
