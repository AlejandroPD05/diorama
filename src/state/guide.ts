import { create } from 'zustand'
import { isPlant } from '@/domain/types'
import { useEditor } from './editor'
import { loadPreferences, savePreferences, type Origin } from './preferences'
import { useProjects } from './projects'
import { useStudio } from './studio'

export type GuideAction = 'substrate' | 'plants' | 'play'

interface Step {
  text: string
  /** Se cumple con el estado real, no con pulsar «siguiente». */
  done(): boolean
  action?: { label: string; kind: GuideAction }
}

/** En el modo creativo no hay tiempo que poner en marcha. */
const isCreative = () => useStudio.getState().mode === 'creative'

const STEPS: Record<Origin, readonly Step[]> = {
  new: [
    { text: 'Empieza por el suelo: grava para drenar y tierra encima.', done: () => useStudio.getState().design.substrate.length >= 2, action: { label: 'Ver sustratos', kind: 'substrate' } },
    { text: 'Coloca musgo o alguna planta.', done: () => useStudio.getState().design.elements.some(isPlant), action: { label: 'Ver plantas', kind: 'plants' } },
    { text: 'Pon en marcha el tiempo para ver cómo evoluciona.', done: () => !useStudio.getState().paused || isCreative(), action: { label: 'Empezar', kind: 'play' } },
  ],
  demo: [
    { text: 'Arrastra para girar la vista. Pulsa una planta para ver cómo está.', done: () => useEditor.getState().selectedId !== null },
    { text: 'Acelera el tiempo o avanza unos días y observa qué cambia.', done: () => useStudio.getState().speed > 1 || useStudio.getState().snapshot.queuedMinutes > 0 || isCreative() },
  ],
}

interface GuideState {
  origin: Origin | null
  step: number
  skip(): void
}

export const useGuide = create<GuideState>()((set, get) => ({
  origin: null,
  step: 0,
  skip: () => {
    const { origin } = get()
    if (origin) savePreferences({ guidesSeen: [...new Set([...loadPreferences().guidesSeen, origin])] })
    set({ origin: null, step: 0 })
  },
}))

export const guideStep = ({ origin, step }: Pick<GuideState, 'origin' | 'step'>) => {
  const steps = origin && STEPS[origin]
  return steps?.[step] ? { ...steps[step], number: step + 1, total: steps.length } : null
}

function advance() {
  const guide = useGuide.getState()
  if (!guide.origin) return
  const steps = STEPS[guide.origin]
  let { step } = guide
  while (steps[step]?.done()) step++
  if (step >= steps.length) guide.skip()
  else if (step !== guide.step) useGuide.setState({ step })
}

useStudio.subscribe(advance)
useEditor.subscribe(advance)
// La guía acompaña al primer proyecto de cada tipo; al abrir uno guardado ya no hace falta.
useProjects.subscribe((s, before) => {
  if (s.current?.id === before.current?.id) return
  const origin = s.current && s.savedAt === null ? s.current.origin : null
  useGuide.setState({ origin: origin && !loadPreferences().guidesSeen.includes(origin) ? origin : null, step: 0 })
  advance()
})
