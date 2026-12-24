import { describe, expect, it } from 'vitest'
import type { DioramaDesign, PlantSpeciesId } from '@/domain/types'
import { advanceEcosystem, createEcoState, type StressFactor, summarize } from '@/ecology'
import { DAY, design, mean, plant,  } from './helpers'

const start = (d: DioramaDesign, plantSize = 0.4) => createEcoState(d, { plantSize })

describe('exceso de plantas', () => {
  it('plantar en exceso encadena competencia, sombra y agotamiento del suelo', () => {
    const species: PlantSpeciesId[] = ['fern', 'fittonia', 'creeper', 'broadleaf', 'climber', 'moss']
    const run = (count: number) => {
      const d = design(Array.from({ length: count }, (_, i) => {
        const r = 1.25 * Math.sqrt((i + 0.5) / count)
        return plant(`p${i}`, species[i % 6], Math.cos(i * 2.399) * r, Math.sin(i * 2.399) * r)
      }), { ventilation: 0 })
      const s = start(d)
      const factors: (StressFactor | null)[][] = []
      for (const days of [10, 60]) {
        advanceEcosystem(s, d, days * DAY)
        factors.push(Object.values(s.plants).map((p) => p.limiting))
      }
      return { factors, health: summarize(s, d).plantHealth!, nutrients: summarize(s, d).nutrients, light: mean(Object.values(s.plants).map((p) => p.lightAverage)) }
    }
    const sparse = run(6)
    const dense = run(60)
    expect(sparse.factors[0].every((f) => f === null)).toBe(true)
    expect(dense.factors[0].filter((f) => f === 'crowding').length).toBeGreaterThan(30)
    expect(dense.factors[1].filter((f) => f === 'nutrients').length).toBeGreaterThan(5)
    expect(dense.light).toBeLessThan(sparse.light * 0.6)
    expect(dense.nutrients).toBeLessThan(sparse.nutrients / 2)
    expect(dense.health).toBeLessThan(sparse.health - 0.2)
  })
})
