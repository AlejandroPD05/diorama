import { describe, expect, it } from 'vitest'
import type { DioramaDesign } from '@/domain/types'
import { advanceEcosystem, createEcoState, type EcoState } from '@/ecology'
import { DEFAULT_VISUAL, vigorOf, type Vigor, visualTarget } from '@/graphics/elements/core/visual'
import { DAY, design, plant, withEnvironment } from './ecology/helpers'

const visual = (s: EcoState) => visualTarget(s.plants.p, { ...DEFAULT_VISUAL })
const vigor = (s: EcoState): Vigor => vigorOf(visual(s))
const start = (d: DioramaDesign) => createEcoState(d, { plantSize: 0.4 })

describe('el aspecto sale del estado ecológico', () => {
  it('una planta que crece se dibuja mayor y sin síntomas', () => {
    const d = design([plant('p', 'fern', 0, 0)])
    const s = start(d)
    const { size } = visual(s)
    advanceEcosystem(s, d, 20 * DAY)
    expect(visual(s).size).toBeGreaterThan(size + 0.02)
    expect(vigor(s)).toMatchObject({ collapse: 0 })
    expect(vigor(s).brown).toBeLessThan(0.05)
  })

  it('sin agua se dobla, amarillea y pierde hojas; al morir se seca y se va hundiendo', () => {
    const d = withEnvironment(design([plant('p', 'fern', 0, 0)]), { ventilation: 1 })
    const s = start(d)
    const fresh = vigor(s)
    let wilting: Vigor | null = null
    for (let day = 0; day < 60 && s.plants.p.alive; day++) {
      advanceEcosystem(s, d, DAY)
      if (s.plants.p.alive) wilting = vigor(s)
    }
    expect(s.plants.p.alive).toBe(false)
    for (const symptom of ['wilt', 'yellow', 'loss'] as const) expect(wilting![symptom], symptom).toBeGreaterThan(fresh[symptom] + 0.1)

    const dead = vigor(s)
    advanceEcosystem(s, d, 5 * DAY)
    expect(dead.brown).toBeGreaterThan(0.5)
    expect(vigor(s).collapse).toBeGreaterThan(dead.collapse + 0.2)
  })
})
