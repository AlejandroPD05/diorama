import { describe, expect, it } from 'vitest'
import { NEUTRAL, type Reading } from '@/domain/calibration'
import { advanceEcosystem } from '@/ecology'
import { calibrate, readiness, usable } from '@/ecology/calibration'
import { DAY } from './helpers'
import { design, eco, measure, ORIGIN } from './real'

describe('calibración con mediciones reales', () => {
  it('si el modelo ya acierta, lo dice y no cambia nada', () => {
    const { useless, factors } = calibrate(eco(), design, measure(NEUTRAL, 3))
    expect(useless).toBe(true)
    for (const id of ['warming', 'evaporation', 'leakage'] as const) expect(Math.abs(Math.log(factors[id]))).toBeLessThan(0.25)
  }, 60_000)

  it('una magnitud que se empieza a medir días después no falsea el ajuste', () => {
    const readings = measure(NEUTRAL, 5).map((r) => (r.minutes < ORIGIN + 3 * DAY ? { ...r, soil: null } : r))
    const { useless, before } = calibrate(eco(), design, readings)
    expect(before.soil!).toBeLessThan(0.01)
    expect(useless).toBe(true)
  }, 60_000)

  it('con la humedad mantenida compara con el humidificador en marcha', () => {
    const held = { ...design, environment: { ...design.environment, heldHumidity: 0.85 } }
    const { useless } = calibrate(eco(), held, measure(NEUTRAL, 4, 0, held))
    expect(useless).toBe(true)
  }, 60_000)

  it('exige lecturas suficientes y solo usa las tres últimas semanas', () => {
    const at = (h: number): Reading => ({ minutes: ORIGIN + h * 60, temperature: 20, humidity: null, soil: null, water: null })
    expect(readiness([])).toEqual({ ok: false, reason: 'few' })
    expect(readiness([0, 1, 2, 3, 4, 5].map(at))).toEqual({ ok: false, reason: 'short' })
    expect(readiness([0, 6, 12, 18, 24, 30].map(at))).toEqual({ ok: true })
    expect(usable([at(0), at(24 * 40), at(24 * 39)]).map((r) => r.minutes)).toEqual([at(24 * 39).minutes, at(24 * 40).minutes])
  })

  it('el ajuste neutro no altera la simulación y no toca el ecosistema de partida', () => {
    const a = eco(), b = eco()
    advanceEcosystem(a, design, 3 * DAY)
    const none = { temperature: null, humidity: null, soil: null }
    advanceEcosystem(b, { ...design, calibration: { readings: [], fit: { factors: NEUTRAL, before: none, after: none, readings: 0 } } }, 3 * DAY)
    expect(JSON.stringify(b)).toBe(JSON.stringify(a))
    const untouched = JSON.stringify(a)
    calibrate(a, design, measure(NEUTRAL, 2))
    expect(JSON.stringify(a)).toBe(untouched)
  }, 60_000)
})
