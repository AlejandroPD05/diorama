import { useEffect } from 'react'
import { catalogItem } from '@/domain/catalog'
import { soilMoistureAt } from '@/ecology'
import { describeProblem, useEditor, WATERING_RADIUS } from '@/state/editor'
import { guideStep, useGuide, type GuideAction } from '@/state/guide'
import { hasSheet, type Side, useLayout } from '@/state/layout'
import { getEco, useStudio } from '@/state/studio'
import { focusPanel, useFocusReturn } from './focus'
import { healthLabel, milliliters, percent } from './format'
import { useLibrary } from './library/store'
import { SaveFailureNotice } from './projects/SaveIndicator'

const NOTICE_MS = 5000

const GUIDE_ACTION: Record<GuideAction, () => void> = {
  substrate: () => useLibrary.getState().show('substrate'),
  plants: () => useLibrary.getState().show('plant'),
  play: () => useStudio.getState().setPaused(false),
}

function Guide() {
  const root = useFocusReturn<HTMLElement>('left')
  const origin = useGuide((s) => s.origin)
  const step = useGuide((s) => s.step)
  const skip = useGuide((s) => s.skip)
  const current = guideStep({ origin, step })
  if (!current) return null
  const { action } = current
  return (
    <section ref={root} aria-label="Guía" className="pointer-events-auto rounded-lg bg-panel px-4 pt-3 pb-1 max-studio:flex max-studio:items-center max-studio:gap-3 max-studio:py-1">
      <p><span className="tabular text-muted">{current.number} de {current.total}.</span> {current.text}</p>
      <div className="-mx-3 flex shrink-0 justify-end">
        <button type="button" onClick={skip} className="h-10 rounded-md px-3 text-muted hover:text-ink">Omitir<span className="max-studio:sr-only"> guía</span></button>
        {action && <button type="button" onClick={GUIDE_ACTION[action.kind]} className="h-10 rounded-md px-3 font-bold hover:bg-line">{action.label}</button>}
      </div>
    </section>
  )
}

/** Lo que hace la herramienta activa, con su salida. */
function Hint({ side, onFinish, children }: { side: Side; onFinish: () => void; children: string }) {
  const root = useFocusReturn<HTMLDivElement>(side)
  return (
    <div ref={root} className="pointer-events-auto flex items-center gap-3 rounded-lg bg-panel py-1 pr-1 pl-4">
      {children}
      <button type="button" onClick={onFinish} className="h-10 rounded-md px-3 font-bold hover:bg-line">Terminar</button>
    </div>
  )
}

/** Con los paneles plegados en hojas, lo seleccionado se resume aquí en vez de tapar la escena. */
function Selected() {
  const selectedId = useEditor((s) => s.selectedId)
  const hidden = useLayout((s) => !s.compact || s.right)
  const element = useStudio((s) => s.design.elements.find((e) => e.id === selectedId))
  const plant = useStudio((s) => s.snapshot.plants.find((p) => p.id === selectedId))
  if (hidden || !element) return null
  return (
    <div className="pointer-events-auto flex items-center gap-2 rounded-lg bg-panel py-1 pr-1 pl-4">
      <p><b>{catalogItem(element.variant).name}</b>{plant && <span className="text-muted"> {plant.alive ? healthLabel(plant.health) : 'Ha muerto'}</span>}</p>
      <button type="button" onClick={() => {
        useLayout.getState().show('right')
        focusPanel('right')
      }} className="h-10 rounded-md px-3 font-bold hover:bg-line">Ver y editar</button>
    </div>
  )
}

/** Instrucciones de la herramienta activa y avisos breves. */
export function EditorStatus() {
  const tool = useEditor((s) => s.tool)
  const problem = useEditor((s) => s.draft?.problem ?? null)
  const notice = useEditor((s) => s.notice)
  const sheet = useLayout(hasSheet)
  const aim = useEditor((s) => s.aim)
  const dose = useEditor((s) => s.dose.spot)
  // La humedad de la zona cambia con el tiempo y con cada riego.
  useStudio((s) => aim && s.snapshot)
  const setTool = useEditor((s) => s.setTool)
  const dismissNotice = useEditor((s) => s.dismissNotice)

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(dismissNotice, NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notice, dismissNotice])

  const hint =
    tool.kind === 'place' ? `Pulsa el terreno para colocar: ${catalogItem(tool.variant).name.toLowerCase()}.`
    : tool.kind === 'sculpt' ? `Mantén pulsado sobre el terreno para ${tool.direction > 0 ? 'elevarlo' : 'hundirlo'}.`
    : aim ? `Pulsa donde quieras regar ${milliliters(dose * 1000)}. Humedad de la zona: ${percent(soilMoistureAt(getEco(), useStudio.getState().design, aim.x, aim.z, WATERING_RADIUS))}.`
    : null
  const warning = problem ? describeProblem(problem) : notice?.text
  return (
    <div data-chrome="top" className="pointer-events-none mx-auto grid w-fit max-w-[30rem] shrink-0 justify-items-center gap-2 studio:absolute studio:inset-x-0 studio:top-24 studio:z-10 studio:max-w-[min(30rem,calc(100vw-44rem))] roomy:top-4 roomy:max-w-[30rem]">
      {hint && <Hint side={aim ? 'right' : 'left'} onFinish={() => setTool({ kind: 'select' })}>{hint}</Hint>}
      {!hint && <Selected />}
      {!hint && !sheet && <Guide />}
      <SaveFailureNotice />
      <p role="status" className={warning ? 'rounded-lg bg-panel px-4 py-2 text-clay' : 'sr-only'}>{warning ?? ''}</p>
    </div>
  )
}
