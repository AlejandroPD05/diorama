import { describe, expect, it } from 'vitest'
import type { DioramaDesign, EnvironmentSettings, PlantSpeciesId } from '@/domain/types'
import { advanceEcosystem, applyEcoAction, createEcoState, type EcoState, type StressFactor,  } from '@/ecology'
import { DAY, design, observe, plant, withEnvironment } from './helpers'

const start = (d: DioramaDesign, plantSize = 0.4) => createEcoState(d, { plantSize })

describe('estrés, muerte y descomposición', () => {
  const adverse: [StressFactor, Partial<EnvironmentSettings>, PlantSpeciesId][] = [
    ['light-low', { lightIntensity: 0.03 }, 'climber'],
    ['light-high', { lightIntensity: 1.5, photoperiod: 20 }, 'fittonia'],
    ['cold', { roomTemperature: 4 }, 'fittonia'],
    ['heat', { roomTemperature: 40 }, 'moss'],
    ['drought', { ventilation: 1 }, 'fern'],
  ]
  it.each(adverse)('un ambiente persistentemente adverso (%s) deteriora y acaba matando', (factor, environment, species) => {
    const d = design([plant('p', species, 0, 0)], environment)
    const s = start(d, 0.5)
    let limiting: StressFactor | null = null
    const health = [s.plants.p.health]
    for (let i = 0; i < 60 && s.plants.p.alive; i++) {
      advanceEcosystem(s, d, DAY)
      health.push(s.plants.p.health)
      limiting = s.plants.p.limiting ?? limiting
      // Nada mata en un par de días: hace falta adversidad sostenida.
      if (i < 3) expect(s.plants.p.alive).toBe(true)
    }
    expect(limiting).toBe(factor)
    expect(s.plants.p.alive).toBe(false)
    expect(health.at(-2)).toBeLessThan(health[0] / 2)
    const death = s.events.find((e) => e.kind === 'death')
    expect(death).toMatchObject({ elementId: 'p', data: { factor } })
    expect(s.events.some((e) => e.kind === 'deterioration' && e.elementId === 'p')).toBe(true)
  })

  it('con el suelo húmedo pero la tapa abierta y calor, lo que limita al musgo es el aire seco', () => {
    const d = design([plant('m', 'moss', 0, 0)], { ventilation: 1, roomTemperature: 30, lightIntensity: 0.7 },
      { substrate: [{ material: 'gravel', thickness: 0.2 }, { material: 'soil', thickness: 0.1 }] })
    const s = start(d)
    for (let i = 0; i < 12; i++) {
      applyEcoAction(s, d, { type: 'water', liters: 0.04, x: 0, z: 0, radius: 0.35 })
      advanceEcosystem(s, d, DAY)
    }
    expect(s.plants.m.limiting).toBe('dry-air')
    const closed = withEnvironment(d, { ventilation: 0 })
    advanceEcosystem(s, closed, 2 * DAY)
    expect(s.plants.m.limiting).not.toBe('dry-air')
  })

  it('sin horas de luz no hay destello a mediodía', () => {
    const d = design([plant('f', 'fern', 0, 0)], { photoperiod: 0 })
    const s = start(d)
    let brightest = s.daylight
    observe(s, d, 2, () => { brightest = Math.max(brightest, s.daylight) })
    expect(brightest).toBe(0)
    expect(s.plants.f.limiting).toBe('light-low')
  })

  it('el riego excesivo sostenido encharca y perjudica a la especie sensible antes que al musgo', () => {
    const d = design([plant('b', 'broadleaf', -0.6, 0), plant('m', 'moss', 0.6, 0)], { ventilation: 0, lightIntensity: 0.7 })
    const s = start(d, 0.5)
    for (let i = 0; i < 12; i++) {
      applyEcoAction(s, d, { type: 'water', liters: 0.4 })
      advanceEcosystem(s, d, DAY)
    }
    expect(s.plants.b.limiting).toBe('waterlogging')
    expect(s.plants.b.health).toBeLessThan(s.plants.m.health)
  })

  it('la turgencia cae en horas o pocos días y se recupera al regar, sin matar', () => {
    const d = design([plant('f', 'fittonia', 0, 0)])
    const s = start(d, 0.5)
    dry(s)
    advanceEcosystem(s, d, DAY)
    const wilted = s.plants.f.hydration
    expect(wilted).toBeLessThan(0.4)
    expect(s.plants.f.health).toBeGreaterThan(0.5)
    applyEcoAction(s, d, { type: 'water', liters: 0.7 })
    advanceEcosystem(s, d, 12 * 60)
    expect(s.plants.f.hydration).toBeGreaterThan(wilted + 0.3)
  })

  it('una planta muerta encoge y su biomasa pasa a materia orgánica en 2–3 semanas', () => {
    const d = design([plant('p', 'fern', 0, 0)], { ventilation: 0 })
    const s = start(d, 0.7)
    s.plants.p.alive = false
    s.plants.p.health = 0
    const organic = () => s.cells.organic.reduce((a, b) => a + b, 0)
    const before = organic()
    advanceEcosystem(s, d, 3 * DAY)
    expect(organic()).toBeGreaterThan(before)
    expect(s.plants.p.size).toBeGreaterThan(0.3)
    advanceEcosystem(s, d, 18 * DAY)
    expect(s.plants.p.daysDead).toBeCloseTo(21, 6)
    expect(s.plants.p.size).toBeLessThan(0.05)
    expect(s.events.filter((e) => e.kind === 'decomposition').map((e) => e.data.stage)).toEqual(['half', 'remains'])
  })
})

/** Retira el 90 % del agua del suelo y del drenaje manteniendo el balance. */
function dry(s: EcoState): void {
  let removed = s.drainageWater * 0.98
  s.drainageWater *= 0.02
  s.cells.soilWater = s.cells.soilWater.map((w) => {
    removed += w * 0.9
    return w * 0.1
  })
  s.ledger.lost += removed
}
