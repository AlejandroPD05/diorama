import { createRng } from '@/core/rng'
import type { CalibrationFactors, Reading } from '@/domain/calibration'
import { createDemoDesign, DEMO_PLANT_SIZE } from '@/domain/demo'
import type { DioramaDesign } from '@/domain/types'
import { advanceEcosystem, applyEcoAction, createEcoState, summarize } from '@/ecology'
import { DAY } from './helpers'

const base = createDemoDesign()
export const design: DioramaDesign = { ...base, environment: { ...base.environment, ventilation: 0.2 } }
export const ORIGIN = 20_000 * DAY

/** Terrario «real»: el mismo modelo con otros factores, medido cada seis horas y con el ruido de un termohigrómetro. */
export function measure(factors: CalibrationFactors, days: number, noise = 0, from = design): Reading[] {
  const none = { temperature: null, humidity: null, soil: null }
  const real: DioramaDesign = { ...from, calibration: { readings: [], fit: { factors, before: none, after: none, readings: 0 } } }
  const state = createEcoState(real, { startMinutes: 480, plantSize: DEMO_PLANT_SIZE })
  const rng = createRng(7)
  const readings: Reading[] = []
  for (let k = 0; k <= days * 4; k++) {
    const s = summarize(state, real)
    const water = k === 12 ? 0.15 : null
    const off = (scale: number) => noise * scale * rng.range(-1, 1)
    readings.push({ minutes: ORIGIN + state.minutes, temperature: s.airTemperature + off(0.5), humidity: Math.min(1, s.airHumidity + off(0.03)), soil: s.soilMoisture + off(0.03), water })
    if (water) applyEcoAction(state, real, { type: 'water', liters: water })
    advanceEcosystem(state, real, 360)
  }
  return readings
}
export const eco = () => createEcoState(design, { startMinutes: 700, plantSize: DEMO_PLANT_SIZE })
