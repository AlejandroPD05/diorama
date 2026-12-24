import { describe, expect, it, vi } from 'vitest'
import { advanceEcosystem, applyEcoAction, createEcoState, summarize, totalWater } from '@/ecology'
import { plansFor, project, wateringHabit } from '@/ecology/projection'
import { createDemoDesign, DEMO_PLANT_SIZE } from '@/domain/demo'
import { MINUTES_PER_DAY as DAY } from '@/ecology/types'
import { withEnvironment } from './helpers'

vi.setConfig({ testTimeout: 60_000 })

const demo = createDemoDesign()
const start = () => createEcoState(demo, { startMinutes: 540, plantSize: DEMO_PLANT_SIZE })

describe('proyecciones', () => {
  it('no tocan el ecosistema y coinciden con lo que ocurre si se cumple el plan', () => {
    const s = start()
    advanceEcosystem(s, demo, DAY + 130)
    const before = JSON.stringify(s)
    const p = project(s, demo, { watering: null }, 4)
    expect(JSON.stringify(s)).toBe(before)
    advanceEcosystem(s, demo, 4 * DAY)
    expect(p.end).toBe(s.minutes)
    expect(p.plants).toEqual(Object.values(s.plants))
    expect(p.history.soil).toHaveLength(4 * 24 + 1)
    for (const key of ['soil', 'health', 'temperature'] as const) expect(p.history[key]).toEqual(s.history[key].slice(-97))
  })

  it('un riego periódico equivale a regar a mano los mismos días', () => {
    const s = start()
    applyEcoAction(s, demo, { type: 'water', liters: 0.1 })
    const p = project(s, demo, { watering: { liters: 0.1, everyDays: 2 } }, 5)
    advanceEcosystem(s, demo, 2 * DAY)
    applyEcoAction(s, demo, { type: 'water', liters: 0.1 })
    advanceEcosystem(s, demo, 2 * DAY)
    applyEcoAction(s, demo, { type: 'water', liters: 0.1 })
    advanceEcosystem(s, demo, DAY)
    expect(p.history.soil).toEqual(s.history.soil.slice(-121))
    expect(p.events.filter((e) => e.kind === 'watering')).toHaveLength(2)
  })

  it('el escenario cambia el resultado en el sentido esperado', () => {
    const open = withEnvironment(demo, { ventilation: 0.6 })
    const s = createEcoState(open, { startMinutes: 540, plantSize: DEMO_PLANT_SIZE })
    const watered = project(s, open, { watering: { liters: 0.2, everyDays: 2 } }, 8)
    const dry = project(s, open, { watering: null }, 8)
    expect(dry.history.soil.at(-1)!).toBeLessThan(watered.history.soil.at(-1)! - 0.1)
    // Cien mililitros al día son demasiados para este recipiente: también lo dice la proyección.
    expect(watered.diagnoses.map((d) => d.kind)).toContain('waterlogging')
    expect(watered.history.health.at(-1)!).toBeLessThan(dry.history.health.at(-1)!)
    const hot = project(s, open, { watering: null, environment: { roomTemperature: 36 } }, 3)
    expect(hot.history.temperature.at(-1)!).toBeGreaterThan(dry.history.temperature[72]! + 10)
  })

  it('la costumbre de riego sale de los riegos reales, sin exagerar uno solo', () => {
    const s = start()
    expect(wateringHabit(s)).toBeNull()
    applyEcoAction(s, demo, { type: 'water', liters: 0.1 })
    expect(wateringHabit(s)).toEqual({ liters: 0.1, everyDays: 7 })
    for (let i = 0; i < 4; i++) {
      advanceEcosystem(s, demo, 2 * DAY)
      applyEcoAction(s, demo, { type: 'water', liters: 0.1 })
    }
    const habit = wateringHabit(s)!
    expect(habit).toEqual({ liters: expect.closeTo(0.1, 9), everyDays: 2 })
    const { baseline, altered } = plansFor(s, demo, { kind: 'stop-watering' })
    expect(baseline.watering).toEqual(habit)
    expect(altered.watering).toBeNull()
    const same = plansFor(s, demo, { kind: 'temperature', value: demo.environment.roomTemperature })
    expect(same.altered).toEqual(same.baseline)
    expect(plansFor(s, demo, { kind: 'light', value: 4 }).altered).toEqual({ watering: habit, environment: { photoperiod: 4 } })
  })
})

it('una costumbre regular se reconoce cualquier día, aunque se riegue en varias veces o se haya dejado', () => {
  const at = (day: number, waterings: [day: number, liters: number][]) => {
    const s = start()
    s.minutes = day * DAY
    s.events = waterings.map(([d, liters], id) => ({ id, minutes: Math.round(d * DAY), kind: 'watering', data: { liters, soilMoisture: 0.6 } }))
    return wateringHabit(s)
  }
  const weekly: [number, number][] = [[1, 0.1], [8, 0.1], [15, 0.1], [22, 0.1]]
  for (const day of [8, 9, 10, 12, 14.9, 15, 16, 21, 22, 25, 28.9]) {
    expect(at(day, weekly.filter(([d]) => d <= day)), `día ${day}`).toEqual({ liters: expect.closeTo(0.1, 9), everyDays: 7 })
  }
  expect(at(10, [[1, 0.1], [1.1, 0.1], [4, 0.1], [4.2, 0.1], [7, 0.2]])).toEqual({ liters: expect.closeTo(0.2, 9), everyDays: 3 })
  expect(at(13, [[1, 0.1], [2, 0.1], [3, 0.1]])!.everyDays).toBe(10)
  expect(at(40, weekly)).toBeNull()
})

describe('condiciones forzadas', () => {
  it('un salto a mano no se diagnostica como tendencia', () => {
    const s = start()
    advanceEcosystem(s, demo, 7 * DAY)
    applyEcoAction(s, demo, { type: 'set', metric: 'nutrients', value: 0.5 })
    applyEcoAction(s, demo, { type: 'set', metric: 'soil', value: 0.5 })
    for (let i = 0; i < 30; i++) {
      advanceEcosystem(s, demo, 60)
      expect(s.diagnoses.map((d) => d.kind)).not.toContain('nutrients-falling')
      expect(s.diagnoses.map((d) => d.kind)).not.toContain('soil-drying')
    }
  })

  const balanceError = (s: ReturnType<typeof start>) => Math.abs(totalWater(s) - (s.ledger.input - s.ledger.lost))

  it('la humedad del sustrato y los nutrientes quedan donde se pide y el agua cuadra', () => {
    const s = start()
    advanceEcosystem(s, demo, DAY)
    for (const value of [0.2, 0.9, 0, 0, 0.5, 1.2]) {
      applyEcoAction(s, demo, { type: 'set', metric: 'soil', value })
      expect(summarize(s, demo).soilMoisture).toBeCloseTo(value, 6)
      expect(balanceError(s)).toBeLessThan(1e-9)
    }
    for (const value of [1.2, 0.3, 0, 0, 0.7]) {
      applyEcoAction(s, demo, { type: 'set', metric: 'nutrients', value })
      expect(summarize(s, demo).nutrients).toBeCloseTo(value, 6)
    }
    applyEcoAction(s, demo, { type: 'set', metric: 'soil', value: NaN })
    expect(summarize(s, demo).soilMoisture).toBeCloseTo(1.2, 6)
    expect(s.events.filter((e) => e.kind === 'adjustment').map((e) => e.data.metric)).toEqual(['soil', 'nutrients'])
  })

  it('el humidificador mantiene la humedad del aire, conserva el agua y seca el suelo si el aire es seco', () => {
    const run = (heldHumidity: number | null) => {
      const d = withEnvironment(demo, { heldHumidity })
      const s = createEcoState(d, { startMinutes: 540, plantSize: DEMO_PLANT_SIZE })
      advanceEcosystem(s, d, 5 * DAY)
      expect(balanceError(s)).toBeLessThan(1e-9)
      return { s, summary: summarize(s, d) }
    }
    const free = run(null)
    const dry = run(0.2)
    expect(dry.summary.airHumidity).toBeCloseTo(0.2, 1)
    expect(dry.summary.soilMoisture).toBeLessThan(free.summary.soilMoisture - 0.05)
    expect(run(0.95).summary.airHumidity).toBeCloseTo(0.95, 1)
    expect(dry.s.balance.hours).toBe(0)
  })
})

describe('equilibrio', () => {
  it('se acumula hora a hora, se anota a los siete días y se pierde con su causa', () => {
    const s = start()
    advanceEcosystem(s, demo, 7 * DAY + 60)
    expect(s.balance.hours).toBeGreaterThanOrEqual(168)
    expect(s.events.find((e) => e.kind === 'balance')?.data).toMatchObject({ stage: 'reached', days: 7 })
    const hot = withEnvironment(demo, { roomTemperature: 38 })
    advanceEcosystem(s, hot, 3 * DAY)
    expect(s.balance.hours).toBe(0)
    expect(s.balance.best).toBeGreaterThanOrEqual(168)
    const lost = s.events.findLast((e) => e.kind === 'balance')!
    expect(lost.data.stage).toBe('lost')
    expect(['heat', 'soil-drying', 'drought']).toContain(lost.data.cause)
  })
  it('sin plantas no hay equilibrio, y forzar una magnitud lo reinicia', () => {
    const bare = { ...demo, elements: [] }
    const empty = createEcoState(bare)
    advanceEcosystem(empty, bare, DAY)
    expect(empty.balance).toEqual({ hours: 0, best: 0 })
    const s = start()
    advanceEcosystem(s, demo, DAY)
    expect(s.balance.hours).toBeGreaterThan(0)
    applyEcoAction(s, demo, { type: 'set', metric: 'soil', value: 0.6 })
    expect(s.balance.hours).toBe(0)
  })
})
