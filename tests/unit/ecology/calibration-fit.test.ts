import { describe, expect, it } from 'vitest'
import { calibrate } from '@/ecology/calibration'
import { design, eco, measure } from './real'

describe('calibración con mediciones reales', () => {
  it('recupera cómo es un terrario distinto del modelo, aunque las lecturas tengan ruido', () => {
    const truth = { warming: 1.9, evaporation: 1.5, leakage: 2.2, roomOffset: -1.4 }
    const { factors, before, after, useless } = calibrate(eco(), design, measure(truth, 8, 1))
    expect(useless).toBe(false)
    expect(after.temperature!).toBeLessThan(before.temperature! / 2)
    expect(after.temperature!).toBeLessThan(0.5)
    expect(after.humidity! + after.soil!).toBeLessThan((before.humidity! + before.soil!) * 0.6)
    expect(factors.roomOffset).toBeGreaterThan(-2)
    expect(factors.roomOffset).toBeLessThan(-0.8)
    expect(factors.warming).toBeGreaterThan(1.4)
    expect(factors.leakage * factors.evaporation).toBeGreaterThan(1.8)
  }, 90_000)
})
