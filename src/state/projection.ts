import { create } from 'zustand'
import type { EcoHistory } from '@/ecology/types'
import { HISTORY_KEYS } from '@/ecology/types'
import { type Plan, plansFor, type Projection, type Scenario, type Watering } from '@/ecology/projection'
import type { ProjectionJob } from './projection.worker'
import { getEco, useStudio } from './studio'

export interface ProjectionResult {
  scenario: Scenario
  days: number
  /** Costumbre de riego que se ha supuesto si todo sigue igual. */
  habit: Watering | null
  /** El escenario coincide con lo que ya se hace: no hay nada que comparar. */
  same: boolean
  baseline: Projection
  altered: Projection
  /** Mediciones reales hasta el momento del cálculo. */
  measured: EcoHistory
}

interface ProjectionState {
  status: 'idle' | 'running' | 'failed'
  result: ProjectionResult | null
  run(scenario: Scenario, days: number): void
  clear(): void
}

let workers: Worker[] = []
const stop = () => {
  workers.forEach((w) => w.terminate())
  workers = []
}

/** Cada futuro se calcula en su propio hilo: la escena y el tiempo real no se enteran. */
const compute = (job: ProjectionJob) => new Promise<Projection>((resolve, reject) => {
  const worker = new Worker(new URL('./projection.worker.ts', import.meta.url), { type: 'module' })
  workers.push(worker)
  worker.onmessage = (e: MessageEvent<Projection>) => {
    worker.terminate()
    resolve(e.data)
  }
  worker.onerror = (e) => reject(new Error(e.message))
  worker.postMessage(job)
})

const equal = (a: Plan, b: Plan) => JSON.stringify(a) === JSON.stringify(b)

export const useProjection = create<ProjectionState>()((set) => {
  /** Distingue el cálculo vigente de los que se han abandonado. */
  let latest = 0
  return {
    status: 'idle',
    result: null,
    run: (scenario, days) => {
      stop()
      const ticket = ++latest
      const { design } = useStudio.getState()
      const eco = getEco()
      const { baseline, altered } = plansFor(eco, design, scenario)
      const same = equal(baseline, altered)
      const measured = Object.fromEntries(HISTORY_KEYS.map((k) => [k, [...eco.history[k]]])) as EcoHistory
      set({ status: 'running' })
      const first = compute({ state: eco, design, plan: baseline, days })
      Promise.all([first, same ? first : compute({ state: eco, design, plan: altered, days })]).then(
        ([a, b]) => ticket === latest && set({ status: 'idle', result: { scenario, days, habit: baseline.watering, same, baseline: a, altered: b, measured } }),
        () => ticket === latest && set({ status: 'failed', result: null }),
      )
    },
    clear: () => {
      stop()
      latest++
      set({ status: 'idle', result: null })
    },
  }
})

// Una proyección habla de un ecosistema concreto: reiniciarlo o abrir otro la deja sin sentido.
useStudio.subscribe((s, before) => {
  if (s.epoch !== before.epoch) useProjection.getState().clear()
})
