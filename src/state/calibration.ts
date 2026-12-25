import { create } from 'zustand'
import { MAX_READINGS, type Reading } from '@/domain/calibration'
import type { DioramaDesign } from '@/domain/types'
import { mergeReadings } from '@/domain/readings'
import type { CalibrationResult } from '@/ecology/calibration'
import type { CalibrationJob, CalibrationMessage } from './calibration.worker'
import { getEco, useStudio } from './studio'

interface CalibrationState {
  status: 'idle' | 'running' | 'failed'
  progress: number
  /** Último cálculo de esta sesión, aplicado o no. Las lecturas que usó se guardan para poder dibujarlas. */
  result: (CalibrationResult & { source: Reading[] }) | null
  /** El terrario o las lecturas han cambiado desde el último cálculo, que ya no vale. */
  outdated: boolean
  /** Añade lecturas al terrario. Devuelve cuántas no caben. */
  add(readings: readonly Reading[]): number
  remove(minutes: number): void
  removeAll(): void
  run(): void
  cancel(): void
  apply(): void
  /** Vuelve al modelo general; las lecturas se quedan. */
  withdraw(): void
}

let worker: Worker | null = null
const stop = () => {
  worker?.terminate()
  worker = null
}

const studio = () => useStudio.getState()
const readingsNow = () => studio().design.calibration?.readings ?? []

function store(readings: Reading[], fit = studio().design.calibration?.fit ?? null) {
  const { design, edit } = studio()
  const next = { ...design, calibration: { readings, fit } }
  if (!readings.length && !fit) delete (next as { calibration?: unknown }).calibration
  edit(next)
}

export const useCalibration = create<CalibrationState>()((set, get) => ({
  status: 'idle',
  progress: 0,
  result: null,
  outdated: false,
  add: (added) => {
    const all = mergeReadings(readingsNow(), added)
    const dropped = Math.max(0, all.length - MAX_READINGS)
    store(all.slice(dropped))
    return dropped
  },
  remove: (minutes) => store(readingsNow().filter((r) => r.minutes !== minutes)),
  removeAll: () => store([]),
  run: () => {
    stop()
    const source = readingsNow()
    const { design } = studio()
    set({ status: 'running', progress: 0, result: null, outdated: false })
    const current = new Worker(new URL('./calibration.worker.ts', import.meta.url), { type: 'module' })
    worker = current
    current.onmessage = ({ data }: MessageEvent<CalibrationMessage>) => {
      if ('progress' in data) set({ progress: data.progress })
      else {
        stop()
        set({ status: 'idle', result: { ...data.result, source } })
      }
    }
    current.onerror = () => {
      stop()
      set({ status: 'failed' })
    }
    current.postMessage({ state: getEco(), design, readings: source } satisfies CalibrationJob)
  },
  cancel: () => {
    stop()
    set({ status: 'idle' })
  },
  apply: () => {
    const { result } = get()
    if (!result) return
    const { factors, before, after, readings } = result
    store(readingsNow(), { factors, before, after, readings })
  },
  withdraw: () => store(readingsNow(), null),
}))

// El ajuste es de un terrario concreto: con otro abierto no significa nada.
useStudio.subscribe((s, before) => {
  const { status, result } = useCalibration.getState()
  if (s.epoch === before.epoch) {
    if ((status !== 'running' && !result) || sameTerrarium(s.design, before.design)) return
    // Un ajuste calculado con otra temperatura de sala u otras lecturas corregiría dos veces lo mismo.
    stop()
    useCalibration.setState({ status: 'idle', result: null, outdated: true })
    return
  }
  stop()
  useCalibration.setState({ status: 'idle', result: null, progress: 0, outdated: false })
})

/** Los diseños son inmutables: lo que no ha cambiado es el mismo objeto. Aplicar o retirar el ajuste no cuenta. */
const sameTerrarium = (a: DioramaDesign, b: DioramaDesign): boolean =>
  a === b || (a.container === b.container && a.substrate === b.substrate && a.terrain === b.terrain && a.elements === b.elements && a.environment === b.environment && a.calibration?.readings === b.calibration?.readings)
