import { describe, expect, it, vi } from 'vitest'
import { createDemoDesign, DEMO_PLANT_SIZE } from '@/domain/demo'
import type { DioramaDesign, EnvironmentSettings } from '@/domain/types'
import { advanceEcosystem, applyEcoAction, assess, createEcoState, type EcoState, fertilizerUnits, sampleMinutes, summarize, syncEcoState } from '@/ecology'
import { HISTORY_CAPACITY, HISTORY_KEYS, STRESS_FACTORS, SYSTEM_DIAGNOSES } from '@/ecology/types'
import { describeDiagnosis, verdict } from '@/ui/diagnosis'
import { DAY, design, plant, withEnvironment } from './helpers'

vi.setConfig({ testTimeout: 60_000 })

const demo = createDemoDesign()
const begin = () => createEcoState(demo, { startMinutes: 540, plantSize: DEMO_PLANT_SIZE })
const kinds = (s: EcoState) => s.diagnoses.map((d) => d.kind)
const find = (s: EcoState, kind: string) => s.diagnoses.find((d) => d.kind === kind)
const after = (env: Partial<EnvironmentSettings>, days: number, base: DioramaDesign = demo) => {
  const d = withEnvironment(base, env)
  const s = createEcoState(d, { startMinutes: 540, plantSize: DEMO_PLANT_SIZE })
  advanceEcosystem(s, d, days * DAY)
  return { s, d }
}

describe('diagnósticos', () => {
  it('mientras avisa de que sobra agua, queda agua que retirar', () => {
    const s = begin()
    for (let i = 0; i < 4; i++) applyEcoAction(s, demo, { type: 'water', liters: 0.4 })
    let warned = 0
    for (let hour = 0; hour < 14 * 24; hour++) {
      advanceEcosystem(s, demo, 60)
      if (!find(s, 'waterlogged-base')) continue
      warned++
      expect(summarize(s, demo).surplusWater).toBeGreaterThanOrEqual(0.005)
    }
    expect(warned).toBeGreaterThan(24)
    expect(find(s, 'waterlogged-base')).toBeUndefined()
  })

  it('una muerte se diagnostica en el mismo paso, aunque se pause justo después', () => {
    const { s, d } = after({ roomTemperature: 38 }, 4)
    let deaths = 0
    for (let i = 0; i < (20 * DAY) / 10; i++) {
      const alive = Object.values(s.plants).filter((p) => p.alive).length
      advanceEcosystem(s, d, 10)
      const died = alive - Object.values(s.plants).filter((p) => p.alive).length
      if (died === 0) continue
      deaths += died
      expect(find(s, 'decomposing')?.plants).toEqual(Object.values(s.plants).filter((p) => !p.alive).map((p) => p.id))
    }
    expect(deaths).toBeGreaterThan(1)
  })

  it('no encuentra problemas en la demostración recién abierta', () => {
    expect(begin().diagnoses).toEqual([])
  })

  it.each([
    ['sequía con la tapa abierta', { ventilation: 1 }, 10, 'drought'],
    ['calor', { roomTemperature: 34 }, 4, 'heat'],
    ['frío', { roomTemperature: 6 }, 4, 'cold'],
    ['exceso de luz', { lightIntensity: 1.5, photoperiod: 20 }, 4, 'light-high'],
  ] as const)('%s: señala la causa con cifras que la demuestran', (_, env, days, kind) => {
    const { s } = after(env, days)
    const d = find(s, kind)!
    expect(d).toBeDefined()
    const { value, need } = d.data as { value: number; need: number }
    if (kind === 'heat' || kind === 'light-high') expect(value).toBeGreaterThan(need)
    else expect(value).toBeLessThan(need)
    expect(d.plants.length).toBe(d.data.count)
    for (const id of d.plants) expect(s.plants[id]!.alive).toBe(true)
  })

  it('distingue si la luz falta en la sala o la quita otra planta', () => {
    const { s } = after({ lightIntensity: 0.25 }, 5)
    expect(find(s, 'light-low')!.data.cause).toBe('room')
    // Con esta luz, sin sombra tendría de sobra.
    const open = design([plant('tall', 'climber', 0, 0, 1.4), plant('low', 'broadleaf', 0.12, 0, 0.7)])
    const shaded = withEnvironment(open, { lightIntensity: open.environment.lightIntensity * 0.9 })
    const t = createEcoState(shaded, { plantSize: { tall: 1, low: 0.4 } })
    advanceEcosystem(t, shaded, 4 * DAY)
    expect(find(t, 'light-low')).toMatchObject({ plants: ['low'], data: { cause: 'plants', shader: 'tall' } })
  })

  it('avisa del agua sobrante en cuanto se riega de más, sin esperar a que pase el tiempo', () => {
    const s = begin()
    applyEcoAction(s, demo, { type: 'water', liters: 3 })
    const d = find(s, 'waterlogged-base')!
    expect(d.data.excess).toBeGreaterThan(0)
    expect(d.since).toBe(s.minutes)
    // La medición no se corta en el 100 %: coincide con lo que dicen el diagnóstico y el suceso.
    expect(summarize(s, demo).soilMoisture).toBeGreaterThan(1)
    expect(summarize(s, demo).soilMoisture).toBeCloseTo(Number(s.events.at(-1)!.data.soilMoisture), 9)
  })

  it('no se repite: cada causa aparece una vez aunque la luz vaya y venga a diario, y conserva su inicio', () => {
    const s = begin()
    const seen = new Map<string, number>()
    let before = new Map<string, number>()
    for (let h = 0; h < 45 * 24; h++) {
      advanceEcosystem(s, demo, 60)
      expect(new Set(kinds(s)).size).toBe(s.diagnoses.length)
      const now = new Map(s.diagnoses.map((d) => [d.kind as string, d.since]))
      for (const [kind, since] of now) {
        if (before.has(kind)) expect(since).toBe(before.get(kind))
        else seen.set(kind, (seen.get(kind) ?? 0) + 1)
      }
      before = now
    }
    expect(seen.get('light-low')).toBe(1)
    expect(Math.max(...seen.values())).toBe(1)
  })

  it('retira el diagnóstico cuando la causa se corrige, tras un día remitiendo', () => {
    const { s } = after({ roomTemperature: 33 }, 4)
    expect(kinds(s)).toContain('heat')
    advanceEcosystem(s, demo, 0.5 * DAY)
    expect(find(s, 'heat')!.seen).toBeLessThan(s.minutes)
    advanceEcosystem(s, demo, 2 * DAY)
    expect(kinds(s)).not.toContain('heat')
  })

  it('olvida una planta eliminada', () => {
    const { s } = after({ ventilation: 1 }, 10)
    const empty = { ...demo, elements: demo.elements.filter((e) => !s.plants[e.id]) }
    syncEcoState(s, empty)
    expect(s.diagnoses.flatMap((d) => d.plants)).toEqual([])
  })

  it('al quitar la planta que da sombra, remite sin culpar a la sala', () => {
    const open = design([plant('tall', 'climber', 0, 0, 1.4), plant('low', 'broadleaf', 0.12, 0, 0.7)])
    const shaded = withEnvironment(open, { lightIntensity: open.environment.lightIntensity * 0.9 })
    const s = createEcoState(shaded, { plantSize: { tall: 1, low: 0.4 } })
    advanceEcosystem(s, shaded, 4 * DAY)
    expect(find(s, 'light-low')!.data.cause).toBe('plants')
    const cleared = { ...shaded, elements: shaded.elements.filter((e) => e.id !== 'tall') }
    syncEcoState(s, cleared)
    for (let h = 0; h < 72; h++) {
      expect(find(s, 'light-low')?.data.cause ?? 'plants').toBe('plants')
      advanceEcosystem(s, cleared, 60)
    }
    expect(kinds(s)).not.toContain('light-low')
  })

  it('la evolución cuenta desde que hay plantas, no desde el recipiente vacío', () => {
    const empty = { ...demo, elements: [] }
    const s = createEcoState(empty, { startMinutes: 540 })
    syncEcoState(s, demo)
    advanceEcosystem(s, demo, DAY - 60)
    expect(assess(s).trend).toBeNull()
    advanceEcosystem(s, demo, 2 * DAY)
    expect(assess(s).trend).toMatchObject({ days: 3 })
  })

  it('prevé la sequía antes de que se note y calla la previsión cuando ya ha llegado', () => {
    const d = withEnvironment(demo, { ventilation: 1 })
    const s = createEcoState(d, { startMinutes: 540, plantSize: DEMO_PLANT_SIZE })
    let forecast = -1
    for (let h = 0; h < 12 * 24 && !kinds(s).includes('drought'); h++) {
      advanceEcosystem(s, d, 60)
      if (forecast < 0 && kinds(s).includes('soil-drying')) forecast = s.minutes
    }
    expect(forecast).toBeGreaterThan(0)
    expect(find(s, 'drought')!.since).toBeGreaterThan(forecast)
    expect(kinds(s)).not.toContain('soil-drying')
  })

  it('el abono corrige la falta de nutrientes', () => {
    const s = begin()
    for (const c in s.cells.nutrients) s.cells.nutrients[c] = 0
    advanceEcosystem(s, demo, DAY)
    expect(kinds(s)).toContain('nutrients')
    const before = summarize(s, demo).nutrients
    applyEcoAction(s, demo, { type: 'fertilize', units: fertilizerUnits(demo, 0.25) })
    expect(summarize(s, demo).nutrients - before).toBeCloseTo(0.25, 6)
    applyEcoAction(s, demo, { type: 'fertilize', units: fertilizerUnits(demo, 0.5) })
    advanceEcosystem(s, demo, 2 * DAY)
    expect(kinds(s)).not.toContain('nutrients')
  })

  it('todas las causas tienen título, explicación e intervención, sin huecos', () => {
    const { s } = after({}, 1)
    const plants = Object.values(s.plants)
    const data = { value: 0.2, need: 0.4, count: 1, cause: 'plants', shader: plants[0]!.id, perDay: 0.03, days: 3, species: 'moss', excess: 0.2, capacity: 0.5, share: 0.2, bodies: 1, soil: 0.6, organic: 1 }
    for (const kind of [...STRESS_FACTORS, ...SYSTEM_DIAGNOSES]) {
      const text = describeDiagnosis({ kind, severity: 'notice', since: 0, seen: 0, plants: [plants[1]!.id], data: kind === 'fauna-declining' ? { ...data, fauna: 'isopods', cause: 'dry-soil' } : data }, plants)
      for (const part of Object.values(text)) expect(part, kind).not.toMatch(/undefined|NaN|null|^$/)
    }
  })
})

describe('historial', () => {
  it('toma una muestra por hora en punto, contigua, con los valores del motor', () => {
    const s = createEcoState(demo, { startMinutes: 500 })
    expect(s.history.soil).toHaveLength(0)
    advanceEcosystem(s, demo, 5 * 60)
    expect(s.history.soil).toHaveLength(5)
    expect(sampleMinutes(s, 0)).toBe(540)
    expect(sampleMinutes(s, 4)).toBe(780)
    advanceEcosystem(s, demo, 40)
    expect(s.minutes % 60).toBe(0)
    const now = summarize(s, demo)
    expect(s.history.temperature.at(-1)).toBeCloseTo(now.airTemperature, 2)
    expect(s.history.soil.at(-1)).toBeCloseTo(now.soilMoisture, 4)
    expect(s.history.nutrients.at(-1)).toBeCloseTo(now.nutrients, 4)
  })

  it('conserva treinta días y olvida lo anterior', () => {
    const small = design([])
    const s = createEcoState(small)
    advanceEcosystem(s, small, 32 * DAY)
    for (const key of HISTORY_KEYS) expect(s.history[key]).toHaveLength(HISTORY_CAPACITY)
    expect(s.minutes - sampleMinutes(s, 0)).toBe(30 * DAY)
    expect(s.history.health.every((h) => h === null)).toBe(true)
    expect(assess(s).health).toBeNull()
  })
})

describe('estado general', () => {
  it('pide datos antes de opinar y no toma el ciclo diario por inestabilidad', () => {
    const s = begin()
    expect(assess(s)).toMatchObject({ stability: null, trend: null })
    advanceEcosystem(s, demo, 6 * DAY)
    const { stability, trend } = assess(s)
    expect(stability).toBeGreaterThan(0.8)
    expect(trend!.days).toBe(6)
  })

  it('una planta muerta baja la salud del conjunto y la evolución lo dice', () => {
    const { s } = after({ ventilation: 1 }, 18)
    const plants = Object.values(s.plants)
    expect(plants.some((p) => !p.alive)).toBe(true)
    const { health, trend } = assess(s)
    const visible = plants.filter((p) => p.alive || p.size >= 0.05)
    expect(health).toBeCloseTo(visible.reduce((sum, p) => sum + (p.alive ? p.health : 0), 0) / visible.length, 9)
    expect(trend!.direction).toBe('down')
  })

  it('solo se declara estable un ecosistema vivo, sano y sin problemas', () => {
    const s = begin()
    const say = (state: EcoState) => verdict(state.diagnoses, Object.values(state.plants), assess(state))
    expect(say(s)).toContain('relativamente estables')
    const { s: dead } = after({ ventilation: 1 }, 30)
    expect(Object.values(dead.plants).every((p) => !p.alive)).toBe(true)
    expect(say(dead)).toBe('No queda ninguna planta viva.')
    for (const p of Object.values(s.plants)) p.health = 0.3
    expect(say(s)).toContain('recuperarse')
  })

  it('un cambio brusco reduce la estabilidad y nombra lo que ha cambiado', () => {
    const s = begin()
    advanceEcosystem(s, demo, 4 * DAY)
    const warmer = withEnvironment(demo, { roomTemperature: 30 })
    advanceEcosystem(s, warmer, DAY)
    expect(assess(s)).toMatchObject({ drifting: 'temperature' })
    expect(assess(s).stability).toBeLessThan(0.5)
  })
})
