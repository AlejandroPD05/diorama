import { describe, expect, it } from 'vitest'
import { createDemoDesign, DEMO_PLANT_SIZE } from '@/domain/demo'
import { advanceEcosystem, applyEcoAction, createEcoState } from '@/ecology'
import { EVENT_CAPACITY, LEAF_EVENT_COOLDOWN } from '@/ecology/params'
import { pushEvent } from '@/ecology/events'
import { DAY, design, plant, withEnvironment } from './helpers'

describe('sucesos', () => {
  it('un gesto de riego fragmentado se anota una vez con el total', () => {
    const d = design([])
    const s = createEcoState(d)
    for (let i = 0; i < 5; i++) applyEcoAction(s, d, { type: 'water', liters: 0.02, x: i * 0.1, z: 0 })
    expect(s.events).toHaveLength(1)
    expect(s.events[0].kind).toBe('watering')
    expect(s.events[0].data.liters).toBeCloseTo(0.1, 12)
    advanceEcosystem(s, d, DAY)
    applyEcoAction(s, d, { type: 'water', liters: 0.02 })
    expect(s.events.filter((e) => e.kind === 'watering')).toHaveLength(2)
  })

  it('en la demo surgen hongos, hojas y condensación con identificadores crecientes y sin repeticiones seguidas', () => {
    const d = createDemoDesign()
    const s = createEcoState(d, { plantSize: DEMO_PLANT_SIZE })
    advanceEcosystem(s, d, 25 * DAY)
    const kinds = new Set(s.events.map((e) => e.kind))
    for (const kind of ['fungi', 'new-leaf', 'condensation'] as const) expect(kinds.has(kind)).toBe(true)
    for (let i = 1; i < s.events.length; i++) {
      expect(s.events[i].id).toBeGreaterThan(s.events[i - 1].id)
      expect(s.events[i].minutes).toBeGreaterThanOrEqual(s.events[i - 1].minutes)
    }
    const last = new Map<string, number>()
    for (const e of s.events.filter((e) => e.kind === 'new-leaf')) {
      const id = e.elementId!
      expect(e.minutes - (last.get(id) ?? -Infinity)).toBeGreaterThanOrEqual(LEAF_EVENT_COOLDOWN)
      last.set(id, e.minutes)
    }
    const condensation = s.events.find((e) => e.kind === 'condensation')!
    expect(Number(condensation.data.glassTemperature)).toBeLessThan(Number(condensation.data.dewPoint) + 0.5)
  })

  it('los cambios sostenidos del ambiente se anotan una vez y también su vuelta a la normalidad', () => {
    const cold = design([plant('m', 'moss', 0, 0)], { roomTemperature: 8 })
    const s = createEcoState(cold)
    advanceEcosystem(s, cold, 6 * DAY)
    const temperature = () => s.events.filter((e) => e.data.metric === 'temperature').map((e) => e.data.level)
    expect(temperature()).toEqual(['low'])
    advanceEcosystem(s, withEnvironment(cold, { roomTemperature: 22 }), 4 * DAY)
    expect(temperature()).toEqual(['low', 'normal'])
  })

  it('el registro es un anillo acotado', () => {
    const d = design([])
    const s = createEcoState(d)
    for (let i = 0; i < EVENT_CAPACITY + 50; i++) pushEvent(s, 'environment', { metric: 'soil', value: i })
    expect(s.events).toHaveLength(EVENT_CAPACITY)
    expect(s.events[0].id).toBe(51)
    expect(s.nextEventId).toBe(EVENT_CAPACITY + 51)
  })

  it('el anillo no olvida un aviso ambiental vigente: ni lo repite ni calla la vuelta a la normalidad', () => {
    const cold = design([], { roomTemperature: 8 })
    const s = createEcoState(cold)
    advanceEcosystem(s, cold, 2 * DAY)
    const levels = () => s.events.filter((e) => e.data.metric === 'temperature').map((e) => [e.id, e.data.level])
    const [warning] = levels()
    expect(warning[1]).toBe('low')
    for (let i = 0; i < EVENT_CAPACITY + 50; i++) pushEvent(s, 'watering', { liters: 0.01, soilMoisture: 0.6 })
    expect(s.events).toHaveLength(EVENT_CAPACITY)
    advanceEcosystem(s, cold, 3 * DAY)
    expect(levels()).toEqual([warning])
    advanceEcosystem(s, withEnvironment(cold, { roomTemperature: 22 }), 3 * DAY)
    expect(levels().at(-1)![1]).toBe('normal')
  })
})
