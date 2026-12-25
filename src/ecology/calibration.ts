import { clamp } from '@/core/math'
import { type CalibrationError, type CalibrationFactors, FACTOR_IDS, FACTOR_RANGE, MAGNITUDES, type Magnitude, NEUTRAL, type Reading } from '@/domain/calibration'
import type { DioramaDesign } from '@/domain/types'
import { saturationPressure, vaporCapacity } from './climate'
import { advanceEcosystem, applyEcoAction, summarize } from './engine'
import { gridFor, saturation } from './grid'
import { type EcoState, MINUTES_PER_DAY, STEP_MINUTES } from './types'

/** Diferencia que cuenta como «un error» en cada magnitud: así se pueden sumar grados y porcentajes. */
const SCALE: Record<Magnitude, number> = { temperature: 1, humidity: 0.05, soil: 0.05 }
/** Preferencia por no tocar el modelo: lo que las lecturas no permiten averiguar se queda como estaba. */
const PRIOR = 0.03
/** Se usan como mucho las tres últimas semanas: más allá las plantas ya no son las de ahora. */
export const MAX_SPAN_DAYS = 21
export const MIN_READINGS = 6
export const MIN_SPAN_HOURS = 24
const MAX_TRIALS = 110
/**
 * Movimientos de la búsqueda. Evaporación y fugas se compensan entre sí en la humedad del aire: moviéndolas solo de una
 * en una la búsqueda se atasca a medio camino.
 */
const MOVES: readonly { step: number; along: Partial<CalibrationFactors> }[] = [
  { step: 1.6, along: { roomOffset: 1 } }, { step: 0.8, along: { warming: 1 } }, { step: 0.8, along: { leakage: 1 } }, { step: 0.8, along: { evaporation: 1 } },
  { step: 0.8, along: { evaporation: 1, leakage: 1 } },
]

export interface Curve { minutes: number[]; temperature: number[]; humidity: number[]; soil: number[] }
export interface CalibrationResult {
  factors: CalibrationFactors
  before: CalibrationError
  after: CalibrationError
  readings: number
  /** El ajuste no mejora lo que ya hacía el modelo: no merece la pena aplicarlo. */
  useless: boolean
  /** Lo que calcula el modelo cada hora, sin ajustar y ajustado, desde la primera lectura. */
  curves: { before: Curve; after: Curve }
}

export type Readiness = { ok: true } | { ok: false; reason: 'few' | 'short' }

const measures = (r: Reading) => MAGNITUDES.some((m) => r[m] !== null)

/** Lecturas ordenadas que entran en el ajuste. */
export function usable(readings: readonly Reading[]): Reading[] {
  const sorted = [...readings].sort((a, b) => a.minutes - b.minutes)
  const end = sorted.at(-1)?.minutes ?? 0
  const recent = sorted.filter((r) => end - r.minutes <= MAX_SPAN_DAYS * MINUTES_PER_DAY)
  // Antes de la primera medición no hay de dónde partir.
  return recent.slice(Math.max(0, recent.findIndex(measures)))
}

export function readiness(readings: readonly Reading[]): Readiness {
  const list = usable(readings).filter(measures)
  if (list.length < MIN_READINGS) return { ok: false, reason: 'few' }
  return list.at(-1)!.minutes - list[0]!.minutes < MIN_SPAN_HOURS * 60 ? { ok: false, reason: 'short' } : { ok: true }
}

const withFactors = (design: DioramaDesign, factors: CalibrationFactors): DioramaDesign => ({
  ...design,
  calibration: { readings: [], fit: { factors, before: { temperature: null, humidity: null, soil: null }, after: { temperature: null, humidity: null, soil: null }, readings: 0 } },
})

/** Copia del ecosistema llevada a la hora de la primera lectura. */
function startFrom(eco: EcoState, readings: readonly Reading[]): EcoState {
  const state = structuredClone(eco)
  const minute = Math.round(readings[0]!.minutes / STEP_MINUTES) * STEP_MINUTES
  state.minutes = minute % MINUTES_PER_DAY
  // El registro no hace falta y encarece cada copia.
  state.events = []
  for (const key of Object.keys(state.history) as (keyof EcoState['history'])[]) state.history[key] = []
  return state
}

/** Pone en el modelo el valor medido de una magnitud. Se hace una vez, en su primera medición: desde ahí se compara. */
function anchor(state: EcoState, design: DioramaDesign, m: Magnitude, value: number): void {
  const grid = gridFor(design)
  if (m === 'temperature') {
    const shift = value - state.air.temperature
    state.air.temperature = value
    state.glassTemperature += shift
    for (const c of grid.active) state.cells.temperature[c]! += shift
  } else if (m === 'humidity') state.air.humidity = value
  if (m !== 'soil') state.air.vapor = state.air.humidity * vaporCapacity(grid.airVolume, state.air.temperature) * saturationPressure(state.air.temperature)
  else {
    let sum = 0
    for (const c of grid.active) sum += saturation(state.cells.soilWater[c]!, grid.capacity[c]!)
    const mean = sum / grid.active.length
    for (const c of grid.active) state.cells.soilWater[c] = mean > 0.01 ? state.cells.soilWater[c]! * (value / mean) : grid.capacity[c]! * value
  }
}

/** Recorre las lecturas con unos factores. `visit` recibe cada medición y lo que calcula el modelo en ese momento. */
function replay(eco: EcoState, base: DioramaDesign, readings: readonly Reading[], factors: CalibrationFactors, visit: (m: Magnitude, measured: number, model: number) => void, curve?: Curve): void {
  const design = withFactors(base, factors)
  const state = startFrom(eco, readings)
  const origin = readings[0]!.minutes
  const model = (): Record<Magnitude, number> => {
    const s = summarize(state, design)
    return { temperature: s.airTemperature, humidity: s.airHumidity, soil: s.soilMoisture }
  }
  let elapsed = 0
  const sample = () => {
    if (!curve) return
    const now = model()
    curve.minutes.push(origin + elapsed)
    for (const m of MAGNITUDES) curve[m].push(now[m])
  }
  const anchored = new Set<Magnitude>()
  readings.forEach((r) => {
    const target = Math.round((r.minutes - origin) / STEP_MINUTES) * STEP_MINUTES
    while (elapsed < target) {
      const leg = curve ? Math.min(60 - (elapsed % 60), target - elapsed) : target - elapsed
      advanceEcosystem(state, design, leg)
      elapsed += leg
      if (elapsed % 60 === 0) sample()
    }
    const now = model()
    for (const m of MAGNITUDES) {
      const value = r[m]
      if (value === null) continue
      // La primera de cada magnitud es su punto de partida: no cuenta como acierto ni como error.
      if (anchored.has(m)) visit(m, value, now[m])
      else {
        anchored.add(m)
        anchor(state, design, m, value)
      }
    }
    if (elapsed === 0 && curve?.minutes.length === 0) sample()
    if (r.water) applyEcoAction(state, design, { type: 'water', liters: r.water })
  })
}

function errorsOf(eco: EcoState, design: DioramaDesign, readings: readonly Reading[], factors: CalibrationFactors, curve?: Curve): { mean: CalibrationError; loss: number } {
  const total = { temperature: 0, humidity: 0, soil: 0 }, squares = { ...total }, count = { ...total }
  replay(eco, design, readings, factors, (m, value, model) => {
    const d = Math.abs(model - value)
    total[m] += d
    squares[m] += (d / SCALE[m]) ** 2
    count[m]++
  }, curve)
  const mean = { temperature: null, humidity: null, soil: null } as CalibrationError
  let loss = 0
  for (const m of MAGNITUDES) {
    if (count[m] === 0) continue
    mean[m] = total[m] / count[m]
    loss += squares[m] / count[m]
  }
  return { mean, loss }
}

/** Por debajo, el modelo falla menos de lo que aprecia un termohigrómetro: afinar más sería ajustar el redondeo. */
const NOISE = 0.01

/** Los factores se buscan en logaritmos: duplicar y reducir a la mitad cuentan lo mismo. */
const toSearch = (f: CalibrationFactors) => FACTOR_IDS.map((id) => (id === 'roomOffset' ? f[id] : Math.log(f[id])))
const fromSearch = (v: readonly number[]) => Object.fromEntries(FACTOR_IDS.map((id, i) => {
  const [low, high] = FACTOR_RANGE[id]
  return [id, clamp(id === 'roomOffset' ? v[i]! : Math.exp(v[i]!), low, high)]
})) as unknown as CalibrationFactors

const emptyCurve = (): Curve => ({ minutes: [], temperature: [], humidity: [], soil: [] })

/**
 * Busca los factores que acercan el modelo a las lecturas: prueba a moverlos, se queda con lo que mejora y afina
 * el paso cuando nada mejora. Determinista: las mismas lecturas dan el mismo ajuste.
 */
export function calibrate(eco: EcoState, design: DioramaDesign, all: readonly Reading[], onProgress: (share: number) => void = () => undefined): CalibrationResult {
  const readings = usable(all)
  const cost = (v: readonly number[]) => errorsOf(eco, design, readings, fromSearch(v)).loss + PRIOR * v.reduce((sum, x) => sum + x * x, 0)
  let best = toSearch(NEUTRAL)
  const neutral = cost(best)
  let lowest = neutral
  let trials = 1
  const step = MOVES.map((m) => m.step)
  const direction = MOVES.map(() => 1)
  while (trials < MAX_TRIALS && step.some((s) => s > 0.05)) {
    for (let i = 0; i < step.length; i++) {
      if (step[i]! <= 0.05) continue
      let improved = false
      for (const sign of [direction[i]!, -direction[i]!]) {
        const next = best.map((v, k) => v + sign * step[i]! * (MOVES[i]!.along[FACTOR_IDS[k]!] ?? 0))
        const value = cost(next)
        trials++
        onProgress(Math.min(0.99, trials / MAX_TRIALS))
        if (value >= lowest) continue
        best = next
        lowest = value
        direction[i] = sign
        improved = true
        break
      }
      step[i]! *= improved ? 1.3 : 0.45
    }
  }
  const factors = fromSearch(best)
  const curves = { before: emptyCurve(), after: emptyCurve() }
  const before = errorsOf(eco, design, readings, NEUTRAL, curves.before)
  const after = errorsOf(eco, design, readings, factors, curves.after)
  return { factors, before: before.mean, after: after.mean, readings: readings.filter(measures).length, useless: neutral < NOISE || lowest > neutral * 0.97, curves }
}
