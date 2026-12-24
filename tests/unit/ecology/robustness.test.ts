import { describe, expect, it } from 'vitest'
import { advanceEcosystem, applyEcoAction, createEcoState, ecology, summarize } from '@/ecology'
import { DAY, design, plant, violations } from './helpers'

describe('robustez', () => {
  it('un diseño vacío, sin elementos ni sustrato, funciona', () => {
    for (const substrate of [[], undefined]) {
      const d = design([], {}, { substrate })
      const s = createEcoState(d)
      advanceEcosystem(s, d, 10 * DAY)
      expect(violations(s)).toEqual([])
      expect(summarize(s, d)).toMatchObject({ plantHealth: null, plantCount: 0, aliveCount: 0 })
      const { fauna, ...rest } = summarize(s, d)
      expect([...Object.values(rest), ...Object.values(fauna)].every((v) => v === null || Number.isFinite(v))).toBe(true)
    }
  })

  it('las plantas sin sustrato mueren de sed, sin NaN', () => {
    const d = design([plant('f', 'fern', 0, 0)], {}, { substrate: [] })
    const s = createEcoState(d)
    advanceEcosystem(s, d, 40 * DAY)
    expect(violations(s)).toEqual([])
    expect(s.plants.f.alive).toBe(false)
    expect(s.events.find((e) => e.kind === 'death')?.data.factor).toBe('drought')
  })

  it('un sustrato desmesurado no deja el recipiente sin celdas', () => {
    const d = design([plant('f', 'fern', 0, 0)], {}, { container: 'sphere', substrate: [{ material: 'soil', thickness: 4 }] })
    const s = createEcoState(d)
    advanceEcosystem(s, d, DAY)
    expect(violations(s)).toEqual([])
    expect(s.cells.active.some((a) => a === 1)).toBe(true)
  })

  it('ignora riegos y abonos no válidos', () => {
    const d = design([])
    const s = createEcoState(d)
    const before = structuredClone(s)
    for (const liters of [0, -1, NaN, Infinity]) applyEcoAction(s, d, { type: 'water', liters })
    applyEcoAction(s, d, { type: 'fertilize', units: -3 })
    expect(s).toEqual(before)
  })

  it('expone toda la interfaz del motor y avanza solo pasos completos', () => {
    expect(Object.keys(ecology).sort()).toEqual(
      ['advanceEcosystem', 'applyEcoAction', 'createEcoState', 'stepEcosystem', 'summarize', 'syncEcoState', 'totalWater'],
    )
    const d = design([])
    const s = createEcoState(d, { startMinutes: 0 })
    advanceEcosystem(s, d, 29)
    expect(s.minutes).toBe(20)
  })
})
