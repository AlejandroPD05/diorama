import { describe, expect, it } from 'vitest'
import { applyEcoAction, createEcoState, litersFor, soilAfterWatering, soilMoistureAt, summarize, type WateringSpot } from '@/ecology'
import { DOSE } from '@/ecology/params'
import { design, plant, pond } from './helpers'

const garden = design([plant('fern', 'fern', -0.4, -0.3), pond('pond', 0.5, 0.5)])
const spot: WateringSpot = { x: 0.3, z: 0.3, radius: 0.35 }
const dry = (saturation = 0.3) => {
  const s = createEcoState(garden)
  applyEcoAction(s, garden, { type: 'set', metric: 'soil', value: saturation })
  s.ponds.pond *= 0.4
  return s
}

describe('previsión del riego', () => {
  it.each([['todo el suelo, seco', 0.3, undefined], ['un punto junto a la charca', 0.3, spot], ['un suelo saturado', 1.2, undefined], ['un punto saturado', 1.2, spot]] as const)('acierta lo que pasará al regar %s, sin tocar el estado', (_, saturation, where) => {
    const s = dry(saturation)
    const before = structuredClone(s)
    const predicted = soilAfterWatering(s, garden, 0.2, where)
    expect(s).toEqual(before)
    applyEcoAction(s, garden, { type: 'water', liters: 0.2, ...where })
    expect(predicted).toBeCloseTo(where ? soilMoistureAt(s, garden, where.x, where.z, where.radius) : summarize(s, garden).soilMoisture, 12)
  })
  it('con cero litros da la humedad de ahora', () => {
    const s = dry()
    expect(soilAfterWatering(s, garden, 0)).toBeCloseTo(summarize(s, garden).soilMoisture, 12)
  })
})

describe('dosis para llegar a una humedad', () => {
  it.each([[0.32, undefined], [0.4, undefined], [0.5, spot], [0.7, spot]] as const)('deja el suelo a menos de un paso de %d', (target, where) => {
    const s = dry()
    const liters = litersFor(s, garden, target, where)
    expect(Math.abs(liters / DOSE.step - Math.round(liters / DOSE.step))).toBeLessThan(1e-9)
    expect(soilAfterWatering(s, garden, Math.max(0, liters - DOSE.step), where)).toBeLessThan(target)
    expect(soilAfterWatering(s, garden, liters + DOSE.step, where)).toBeGreaterThan(target)
  })
  it('no propone regar un suelo que ya llega, ni pasa de la dosis máxima', () => {
    expect(litersFor(dry(0.6), garden, 0.5)).toBe(0)
    expect(litersFor(dry(0.05), garden, 1)).toBeCloseTo(DOSE.max, 12)
  })
})
