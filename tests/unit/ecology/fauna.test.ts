import { describe, expect, it } from 'vitest'
import { createDemoDesign } from '@/domain/demo'
import { FAUNA_IDS } from '@/domain/fauna'
import { advanceEcosystem, applyEcoAction, createEcoState, measureEffect, reverseEffect, summarize, syncEcoState } from '@/ecology'
import type { EcoState } from '@/ecology/types'
import { faunaLimit } from '@/ecology/fauna'
import { gridFor } from '@/ecology/grid'
import { DAY, design, observe, plant, pond, violations, waterError, withEnvironment } from './helpers'

const release = (s: EcoState, d: ReturnType<typeof design>) => {
  applyEcoAction(s, d, { type: 'introduce', fauna: 'springtails', count: 50 })
  applyEcoAction(s, d, { type: 'introduce', fauna: 'isopods', count: 10 })
}
const events = (s: EcoState, fauna: string) => s.events.filter((e) => e.kind === 'fauna' && e.data.fauna === fauna).map((e) => e.data.stage)
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)

describe('fauna del suelo', () => {
  it('sin introducirla no aparece, y sin sustrato no hay dónde soltarla', () => {
    const d = design([plant('a', 'fern', 0, 0)])
    const s = createEcoState(d)
    advanceEcosystem(s, d, 5 * DAY)
    expect(summarize(s, d).fauna).toEqual({ springtails: 0, isopods: 0 })
    const bare = design([], {}, { substrate: [] })
    const empty = createEcoState(bare)
    release(empty, bare)
    expect(summarize(empty, bare).fauna).toEqual({ springtails: 0, isopods: 0 })
    expect(empty.events).toEqual([])
  })

  it('en un terrario húmedo se asienta, frena a los hongos y acelera el reciclaje', () => {
    const d = createDemoDesign()
    const s = createEcoState(d, { plantSize: 0.62 }), without = createEcoState(d, { plantSize: 0.62 })
    release(s, d)
    advanceEcosystem(s, d, 25 * DAY)
    advanceEcosystem(without, d, 25 * DAY)
    const { fauna, organic, nutrients } = summarize(s, d)
    expect(fauna.springtails).toBeGreaterThan(150)
    expect(fauna.isopods).toBeGreaterThan(15)
    expect(events(s, 'springtails')).toEqual(['introduced', 'settled'])
    expect(sum(s.cells.fungi)).toBeLessThan(sum(without.cells.fungi) * 0.6)
    expect(organic).toBeLessThan(summarize(without, d).organic)
    expect(nutrients).toBeGreaterThan(summarize(without, d).nutrients)
    expect(violations(s)).toEqual([])
    expect(waterError(s)).toBeLessThan(1e-9)
  })

  it('al secarse el suelo desaparece y el registro dice por qué', () => {
    const d = design([], { ventilation: 1, roomTemperature: 26 })
    const s = createEcoState(d)
    release(s, d)
    let warned = false
    observe(s, d, 30, () => { warned ||= s.diagnoses.some((x) => x.kind === 'fauna-declining' && x.severity === 'notice') })
    expect(summarize(s, d).fauna).toEqual({ springtails: 0, isopods: 0 })
    expect(warned).toBe(true)
    for (const id of FAUNA_IDS) {
      const last = s.events.findLast((e) => e.kind === 'fauna' && e.data.fauna === id)!
      expect(last.data.stage).toBe('extinct')
      expect(['dry-soil', 'dry-air']).toContain(last.data.cause)
    }
  })

  it('cada situación tiene su causa', () => {
    const base = design()
    const limit = (change: (s: EcoState) => void) => {
      const s = createEcoState(base)
      release(s, base)
      s.cells.organic.fill(1)
      s.cells.humidity.fill(0.95)
      s.cells.temperature.fill(20)
      change(s)
      return faunaLimit(s, gridFor(base), 'isopods').cause
    }
    const soil = (k: number) => (s: EcoState) => s.cells.soilWater.forEach((_, c) => { s.cells.soilWater[c] = s.cells.soilCapacity[c]! * k })
    expect(limit(soil(0.05))).toBe('dry-soil')
    expect(limit(soil(1.3))).toBe('flooded')
    expect(limit((s) => { soil(0.8)(s); s.cells.humidity.fill(0.3) })).toBe('dry-air')
    expect(limit((s) => { soil(0.8)(s); s.cells.temperature.fill(3) })).toBe('cold')
    expect(limit((s) => { soil(0.8)(s); s.cells.temperature.fill(38) })).toBe('heat')
    expect(limit((s) => { soil(0.8)(s); s.cells.organic.fill(0) })).toBe('food')
  })

  it('huye del agua y se reparte sin crear ni perder animales', () => {
    const d = design([pond('p', 0, 0, 0.5)])
    const s = createEcoState(d)
    release(s, d)
    expect(summarize(s, d).fauna.isopods).toBeCloseTo(10, 9)
    advanceEcosystem(s, d, 5 * DAY)
    const grid = gridFor(d)
    const under = [...grid.active].filter((c) => grid.pondCover[c]! > 0.99)
    expect(under.length).toBeGreaterThan(0)
    expect(under.reduce((a, c) => a + s.cells.isopods[c]!, 0)).toBeLessThan(0.01)
  })

  it('cambiar de recipiente la conserva y deshacer la devuelve a su sitio', () => {
    const box = design([], {}, { container: 'box' })
    const s = createEcoState(box)
    release(s, box)
    const before = [...s.cells.isopods]
    const dome = withEnvironment(design(), {})
    const effect = measureEffect(s, () => syncEcoState(s, dome))
    expect(summarize(s, dome).fauna.isopods).toBeCloseTo(10, 6)
    reverseEffect(s, box, effect)
    syncEcoState(s, box)
    s.cells.isopods.forEach((v, c) => expect(v).toBeCloseTo(before[c]!, 9))
  })

  it('varias tandas seguidas son un solo suceso', () => {
    const d = design()
    const s = createEcoState(d)
    applyEcoAction(s, d, { type: 'introduce', fauna: 'isopods', count: 10 })
    applyEcoAction(s, d, { type: 'introduce', fauna: 'isopods', count: 10 })
    applyEcoAction(s, d, { type: 'introduce', fauna: 'isopods', count: Number.NaN })
    expect(s.events).toHaveLength(1)
    expect(s.events[0]!.data).toEqual({ fauna: 'isopods', stage: 'introduced', count: 20 })
  })
})
