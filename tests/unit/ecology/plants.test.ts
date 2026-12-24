import { describe, expect, it } from 'vitest'
import type { DioramaDesign, PlantSpeciesId } from '@/domain/types'
import { advanceEcosystem, createEcoState,  } from '@/ecology'
import { DAY, design, observe, plant, rock,  } from './helpers'

const start = (d: DioramaDesign, plantSize = 0.4) => createEcoState(d, { plantSize })

describe('luz', () => {
  it('más luz cambia las condiciones y acelera el crecimiento de una especie que la pide', () => {
    const run = (lightIntensity: number) => {
      const d = design([plant('c', 'climber', 0, 0)], { lightIntensity })
      const s = start(d)
      advanceEcosystem(s, d, 15 * DAY)
      return s
    }
    const dim = run(0.3)
    const bright = run(0.9)
    expect(bright.plants.c.lightAverage).toBeGreaterThan(dim.plants.c.lightAverage)
    expect(bright.plants.c.size).toBeGreaterThan(dim.plants.c.size)
    expect(dim.plants.c.limiting).toBe('light-low')
    expect(bright.plants.c.stress).toBeLessThan(dim.plants.c.stress)
  })

  it('un vecino más alto o una roca encima quitan luz', () => {
    const lightOf = (elements: DioramaDesign['elements']) => {
      const d = design(elements)
      const s = createEcoState(d, { plantSize: { f: 0.5, t: 0.95 }, startMinutes: 12 * 60 })
      advanceEcosystem(s, d, 5 * DAY)
      return s.plants.f.lightAverage
    }
    const f = plant('f', 'fittonia', 0, 0)
    const open = lightOf([f])
    expect(lightOf([f, plant('t', 'climber', 0.1, 0)])).toBeLessThan(open)
    expect(lightOf([f, rock('r', 0.2, 0, 1.4)])).toBeLessThan(open)
  })
})

describe('crecimiento', () => {
  it.each<PlantSpeciesId>(['fern', 'fittonia', 'creeper', 'broadleaf', 'climber', 'moss'])('%s crece en un ambiente adecuado, sin saltos', (species) => {
    const d = design([plant('p', species, 0, 0)], species === 'moss' ? { lightIntensity: 0.6 } : {})
    const s = start(d)
    const p = s.plants.p
    const initial = p.size
    let previous = p.size
    let biggest = 0
    observe(s, d, 30, () => {
      biggest = Math.max(biggest, Math.abs(p.size - previous))
      previous = p.size
    })
    expect(p.alive).toBe(true)
    expect(p.health).toBeGreaterThan(0.8)
    expect(p.size).toBeGreaterThan(initial * 1.15)
    expect(p.size).toBeLessThan(1)
    expect(biggest).toBeLessThan(0.001)
  })

  it('las especies rastreras se expanden y las de porte fijo no', () => {
    const d = design([plant('m', 'moss', -0.6, 0), plant('f', 'fern', 0.6, 0)], { lightIntensity: 0.7 })
    const s = start(d)
    advanceEcosystem(s, d, 20 * DAY)
    expect(s.plants.m.spread).toBeGreaterThan(0)
    expect(s.plants.f.spread).toBe(0)
  })

  it('los vecinos próximos crecen menos que la misma planta aislada', () => {
    const target = plant('t', 'broadleaf', 0, 0)
    const neighbours = [[0.2, 0], [-0.2, 0.1], [0, -0.2], [0.1, 0.22]].map(([x, z], i) => plant(`n${i}`, 'fern', x, z))
    const run = (elements: DioramaDesign['elements']) => {
      const d = design(elements)
      const s = start(d, 0.5)
      advanceEcosystem(s, d, 25 * DAY)
      return s.plants.t
    }
    const alone = run([target])
    const crowded = run([target, ...neighbours])
    const apart = run([target, plant('far', 'fern', 1.2, 0)])
    expect(crowded.size).toBeLessThan(alone.size)
    expect(crowded.size).toBeLessThan(apart.size)
    expect(crowded.lightAverage).toBeLessThan(alone.lightAverage)
  })
})
