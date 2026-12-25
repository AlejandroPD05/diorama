import { create } from 'zustand'
import { createDemoDesign, DEFAULT_ENVIRONMENT, DEMO_PLANT_SIZE } from '@/domain/demo'
import type { DioramaDesign, EnvironmentSettings } from '@/domain/types'
import { applyEcoAction, assess, type Assessment, balanceBreaker, createEcoState, measureEffect, reverseEffect, stepEcosystem, type StoreEffect, summarize, syncEcoState } from '@/ecology'
import type { Diagnosis, EcoAction, EcoState, EcoSummary, PlantState } from '@/ecology/types'
import { MINUTES_PER_DAY } from '@/ecology/types'
import { DEFAULT_VIEW_HOUR, type Mode, START_MINUTES, type Project } from '@/persistence/project'
import { SimulationClock, type Speed } from './clock'
import { DesignHistory, type Step } from './history'
import { loadPreferences, savePreferences, type Theme } from './preferences'
import { beginSkip, clearSkip, endSkip, followSkip, isSkipping, type SkipStop, useSkip } from './skip'

/**
 * El estado ecológico es mutable y vive fuera de Zustand: cambia decenas de veces por segundo y
 * React solo necesita una instantánea periódica (`snapshot`). La escena lo lee con `getEco`.
 */
const initialDesign = createDemoDesign()
let eco: EcoState = createEcoState(initialDesign, { startMinutes: START_MINUTES, plantSize: DEMO_PLANT_SIZE })

export interface SceneLight { minutes: number; environment: EnvironmentSettings }

export const clock = new SimulationClock()
export const getEco = () => eco
const history = new DesignHistory()

/**
 * Plantas retiradas del diseño. Si deshacer las trae de vuelta, recuperan su tamaño y su salud en lugar de
 * reaparecer como recién plantadas. Los ids no se reutilizan, así que solo pueden volver por el historial.
 */
const uprooted = new Map<string, PlantState>()

/** Lleva el ecosistema a otro diseño. `undone` es el efecto de la edición que se deshace. Devuelve el del propio cambio. */
function reconcile(design: DioramaDesign, undone: StoreEffect | null = null): StoreEffect {
  const ids = new Set(design.elements.map((e) => e.id))
  for (const p of Object.values(eco.plants)) if (!ids.has(p.id)) uprooted.set(p.id, p)
  for (const id of ids) {
    const known = uprooted.get(id)
    if (!known) continue
    eco.plants[id] = known
    uprooted.delete(id)
  }
  return measureEffect(eco, () => {
    if (undone) reverseEffect(eco, design, undone)
    syncEcoState(eco, design)
  })
}

export interface Snapshot {
  minutes: number
  queuedMinutes: number
  summary: EcoSummary
  plants: PlantState[]
  diagnoses: readonly Diagnosis[]
  assessment: Assessment
  balance: EcoState['balance']
  /** Lo que impide el equilibrio; null si lo hay. */
  breaker: ReturnType<typeof balanceBreaker>
}

const takeSnapshot = (design: DioramaDesign): Snapshot => ({
  minutes: eco.minutes,
  queuedMinutes: clock.queuedMinutes,
  summary: summarize(eco, design),
  plants: Object.values(eco.plants).map((p) => ({ ...p })),
  diagnoses: eco.diagnoses,
  assessment: assess(eco),
  balance: { ...eco.balance },
  breaker: balanceBreaker(eco),
})

interface StudioState {
  /** Sube con cada decisión del usuario que merece guardarse. El paso del tiempo no cuenta. */
  changes: number
  /** Sube cada vez que se sustituye el ecosistema entero: abrir, crear o reiniciar. */
  epoch: number
  projectName: string
  design: DioramaDesign
  snapshot: Snapshot
  speed: Speed
  paused: boolean
  mode: Mode
  /** Hora con la que se ilumina el modo creativo. */
  viewHour: number
  observing: boolean
  theme: Theme
  canUndo: boolean
  canRedo: boolean
  setSpeed(speed: Speed): void
  setPaused(paused: boolean): void
  /** Lo que hace el botón del reloj: pausa, reanuda o detiene el avance en curso. */
  togglePlay(): void
  skipDays(days: number): void
  /** Detiene el avance pedido y deja el reloj en pausa. */
  stopSkip(): void
  /** Retoma lo que faltaba cuando el avance se detuvo por un problema. */
  continueSkip(): void
  setMode(mode: Mode): void
  setViewHour(hour: number): void
  act(action: EcoAction): void
  /** Como `act`, pero se puede deshacer: para lo que se hace a las plantas (porte, poda, sustitución). */
  shape(action: EcoAction, key?: string): void
  setEnvironment(patch: Partial<EnvironmentSettings>): void
  setObserving(observing: boolean): void
  setTheme(theme: Theme): void
  /** Sustituye el diseño y reconcilia el estado ecológico, sin tocar el historial. Los diseños son inmutables. */
  setDesign(design: DioramaDesign): void
  /** Edición del usuario: como `setDesign`, pero se puede deshacer. `key` agrupa cambios continuos. */
  edit(design: DioramaDesign, key?: string): void
  /** Diseño anterior al paso del historial que `key` continuaría; el actual si empieza uno nuevo. */
  stepBase(key: string): DioramaDesign
  undo(): void
  redo(): void
  rename(name: string): void
  /** Sustituye todo por el contenido de un proyecto. Se queda con `project.eco`: el llamante no debe reutilizarlo. */
  load(project: Pick<Project, 'name' | 'design' | 'eco' | 'clock' | 'mode' | 'viewHour'>): void
  refresh(): void
}

/** Publica un diseño ya reconciliado con el ecosistema. */
function show(design: DioramaDesign) {
  useStudio.setState((s) => ({ design, snapshot: takeSnapshot(design), canUndo: history.canUndo, canRedo: history.canRedo, changes: s.changes + 1 }))
}

const hasLife = () => Object.values(eco.plants).some((p) => p.alive)

/** Humedad media del suelo ahora; null si no hay suelo. */
const soilNow = () => {
  const { design } = useStudio.getState()
  return design.substrate.length ? summarize(eco, design).soilMoisture : null
}

function advance(minutes: number, heedDeaths = true) {
  clock.skip(minutes)
  beginSkip(eco, soilNow(), eco.minutes + clock.queuedMinutes, heedDeaths)
  useStudio.setState((s) => ({ changes: s.changes + 1 }))
  useStudio.getState().refresh()
}

/** Cierra el avance en curso. Si lo detiene un problema, el reloj queda en pausa: a 100x el aviso llegaría tarde. */
function finishSkip(stop: SkipStop | null) {
  const remaining = clock.queuedMinutes
  const running = !clock.paused
  if (stop || remaining) clock.cancelSkip()
  if (stop && running) useStudio.getState().setPaused(true)
  // Antes de cerrarlo: así se sabe que lo ocurrido hasta aquí lo cuenta el resumen.
  useStudio.getState().refresh()
  endSkip(eco, soilNow(), stop, remaining, running)
}

/** Llega a otro punto del historial y devuelve a los depósitos lo que aquel paso les quitó o les dio. */
function travel(step: Step | null) {
  if (!step) return
  history.noteEffect(reconcile(step.design, step.effect))
  show(step.design)
}

export const useStudio = create<StudioState>()((set, get) => ({
  changes: 0,
  epoch: 0,
  projectName: 'Bosque tropical',
  design: initialDesign,
  snapshot: takeSnapshot(initialDesign),
  speed: 1,
  paused: false,
  mode: 'ecosystem',
  viewHour: DEFAULT_VIEW_HOUR,
  observing: false,
  theme: loadPreferences().theme,
  canUndo: false,
  canRedo: false,
  setSpeed: (speed) => {
    clock.speed = speed
    clock.paused = false
    set((s) => ({ speed, paused: false, changes: s.changes + 1 }))
  },
  setPaused: (paused) => {
    clock.paused = paused
    set((s) => ({ paused, changes: s.changes + 1 }))
  },
  togglePlay: () => {
    const { paused, setPaused, stopSkip } = get()
    if (useSkip.getState().target === null) setPaused(!paused)
    else stopSkip()
  },
  skipDays: (days) => {
    if (get().mode === 'creative') return
    advance(days * MINUTES_PER_DAY)
  },
  stopSkip: () => {
    get().setPaused(true)
    finishSkip(null)
  },
  continueSkip: () => {
    const { report } = useSkip.getState()
    if (!report?.stop || !report.remaining || get().mode === 'creative') return
    if (report.running) get().setPaused(false)
    // Quien sigue adelante tras una muerte ya sabe que habrá más.
    advance(report.remaining, !report.deaths.length)
  },
  setMode: (mode) => {
    if (mode === get().mode) return
    // En el modo creativo el tiempo no corre: lo que faltara por avanzar se descarta.
    if (mode === 'creative') {
      clock.reset()
      clearSkip()
    }
    // El humidificador es del modo de experimentación: fuera de él sería una ayuda invisible.
    if (get().design.environment.heldHumidity !== null) get().setEnvironment({ heldHumidity: null })
    set((s) => ({ mode, changes: s.changes + 1 }))
    get().refresh()
  },
  setViewHour: (viewHour) => set((s) => ({ viewHour, changes: s.changes + 1 })),
  act: (action) => {
    applyEcoAction(eco, get().design, action)
    set((s) => ({ changes: s.changes + 1 }))
    get().refresh()
  },
  shape: (action, key) => {
    const { design } = get()
    history.record(design, key ?? null, performance.now())
    history.noteEffect(measureEffect(eco, () => applyEcoAction(eco, design, action)))
    show(design)
  },
  setEnvironment: (patch) => {
    const { design, changes } = get()
    // Cambiar el ambiente no altera depósitos ni elementos: no hace falta reconciliar.
    set({ design: { ...design, environment: { ...design.environment, ...patch } }, changes: changes + 1 })
  },
  setObserving: (observing) => set({ observing }),
  setTheme: (theme) => {
    savePreferences({ theme })
    set({ theme })
  },
  setDesign: (design) => {
    reconcile(design)
    show(design)
  },
  rename: (projectName) => set((s) => ({ projectName, changes: s.changes + 1 })),
  load: (project) => {
    eco = project.eco
    uprooted.clear()
    history.clear()
    clock.reset()
    clock.speed = project.clock.speed
    clock.paused = project.clock.paused
    clock.skip(project.clock.queuedMinutes)
    clearSkip()
    set({
      epoch: get().epoch + 1, projectName: project.name, design: project.design, snapshot: takeSnapshot(project.design), speed: clock.speed, paused: clock.paused, mode: project.mode, viewHour: project.viewHour,
      observing: false, canUndo: false, canRedo: false,
    })
    if (clock.queuedMinutes) beginSkip(eco, soilNow(), eco.minutes + clock.queuedMinutes)
  },
  edit: (design, key) => {
    if (design === get().design) return
    history.record(get().design, key ?? null, performance.now())
    history.noteEffect(reconcile(design))
    show(design)
  },
  stepBase: (key) => history.baseOf(key, performance.now()) ?? get().design,
  undo: () => travel(history.undo(get().design)),
  redo: () => travel(history.redo(get().design)),
  refresh: () => set({ snapshot: takeSnapshot(get().design) }),
}))

/** Luz con la que se dibuja la escena. En el modo creativo es la de un día normal: unas condiciones extremas no deben dejarla a oscuras. */
export const getSceneLight = (): SceneLight => {
  const { mode, viewHour, design: { environment } } = useStudio.getState()
  return mode === 'creative' ? { minutes: viewHour * 60, environment: DEFAULT_ENVIRONMENT } : { minutes: eco.minutes, environment }
}

/** Bucle propio de la simulación, independiente del de dibujo. Devuelve la función de parada. */
export function startSimulation(): () => void {
  let frame = 0
  let last = performance.now()
  let sinceSnapshot = 0
  let dirty = false
  const loop = (time: number) => {
    const dt = (time - last) / 1000
    last = time
    const { design, mode } = useStudio.getState()
    const alive = hasLife()
    const steps = mode === 'creative' ? 0 : clock.tick(dt, () => stepEcosystem(eco, design))
    sinceSnapshot += dt
    dirty ||= steps > 0
    if (steps > 0 && isSkipping()) {
      const stop = followSkip(eco)
      if (stop || !clock.queuedMinutes) finishSkip(stop)
    // Sin nada vivo no tiene sentido que el tiempo siga corriendo solo. Quien lo reanude, que siga.
    } else if (alive && !hasLife()) useStudio.getState().setPaused(true)
    if (dirty && sinceSnapshot >= 0.25) {
      sinceSnapshot = 0
      dirty = false
      useStudio.getState().refresh()
    }
    frame = requestAnimationFrame(loop)
  }
  frame = requestAnimationFrame(loop)
  return () => cancelAnimationFrame(frame)
}
