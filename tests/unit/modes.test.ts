import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createDemoDesign, DEMO_PLANT_SIZE } from '@/domain/demo'
import { advanceEcosystem, createEcoState } from '@/ecology'
import { project } from '@/ecology/projection'
import { compareSeries, divergence, futureOf, groupEvents } from '@/ui/projection/outcome'
import { MemoryStorage } from './storage'

const storage = new MemoryStorage()
vi.stubGlobal('window', Object.assign(new EventTarget(), { localStorage: storage }))
vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible', querySelector: () => null }))
vi.stubGlobal('localStorage', storage)
vi.setConfig({ testTimeout: 60_000 })

const { useStudio, getEco, getSceneLight, clock } = await import('@/state/studio')
const { useEditor } = await import('@/state/editor')
const { useProjection } = await import('@/state/projection')
const studio = () => useStudio.getState()
const plant = (id: string) => getEco().plants[id]!

describe('modos', () => {
  beforeEach(() => {
    const design = createDemoDesign()
    studio().load({ name: 'Prueba', design, eco: createEcoState(design, { startMinutes: 540, plantSize: DEMO_PLANT_SIZE }), mode: 'ecosystem', viewHour: 12, clock: { speed: 1, paused: false, queuedMinutes: 0 } })
    useEditor.getState().reset()
  })

  it('en el creativo el tiempo no corre, no se puede avanzar y la luz es la elegida', () => {
    studio().skipDays(7)
    studio().setMode('creative')
    expect(clock.queuedMinutes).toBe(0)
    studio().skipDays(7)
    expect(clock.queuedMinutes).toBe(0)
    studio().setViewHour(20)
    studio().setEnvironment({ photoperiod: 0 })
    expect(getSceneLight()).toMatchObject({ minutes: 1200, environment: { photoperiod: 12 } })
    studio().setMode('ecosystem')
    expect(getSceneLight()).toMatchObject({ minutes: getEco().minutes, environment: { photoperiod: 0 } })
  })

  it('al salir de la experimentación se apaga el humidificador', () => {
    studio().setMode('experiment')
    studio().setEnvironment({ heldHumidity: 0.3 })
    studio().setMode('ecosystem')
    expect(studio().design.environment.heldHumidity).toBeNull()
  })

  it('el porte de las plantas se elige, respeta el cristal y se deshace', () => {
    studio().setMode('creative')
    const ids = Object.keys(getEco().plants)
    const before = Object.fromEntries(ids.map((id) => [id, plant(id).size]))
    useEditor.getState().grow(ids, 0.4)
    for (const id of ids) expect(plant(id).size).toBeCloseTo(0.4)
    studio().undo()
    for (const id of ids) expect(plant(id).size).toBeCloseTo(before[id]!)
    studio().redo()
    for (const id of ids) expect(plant(id).size).toBeCloseTo(0.4)
    // Un arrastre es un solo paso y se deshace hasta donde empezó.
    const one = ids[0]!
    for (const size of [0.35, 0.3, 0.25]) useEditor.getState().grow([one], size, 'x')
    studio().undo()
    expect(plant(one).size).toBeCloseTo(0.4)
  })

  it('sustituir las muertas las devuelve sanas, deshacer las devuelve muertas y la racha sigue', () => {
    getEco().balance.hours = 300
    const id = Object.keys(getEco().plants)[0]!
    Object.assign(plant(id), { alive: false, health: 0, daysDead: 4 })
    studio().shape({ type: 'renew', ids: [id], size: 0.4 })
    expect(plant(id)).toMatchObject({ alive: true, size: 0.4, daysDead: 0 })
    studio().undo()
    expect(plant(id)).toMatchObject({ alive: false, daysDead: 4 })
    expect(getEco().balance.hours).toBe(300)
  })
})

describe('deshacer cuando ya ha pasado el tiempo', () => {
  beforeEach(() => {
    const design = createDemoDesign()
    studio().load({ name: 'Prueba', design, eco: createEcoState(design, { startMinutes: 540, plantSize: DEMO_PLANT_SIZE }), mode: 'creative', viewHour: 12, clock: { speed: 1, paused: true, queuedMinutes: 0 } })
  })
  it('deshacer un cambio de porte no resucita a la que murió después', () => {
    const [dead, living] = Object.keys(getEco().plants) as [string, string]
    useEditor.getState().grow([dead, living], 0.4)
    Object.assign(plant(dead), { alive: false, health: 0, daysDead: 3, size: 0.2 })
    plant(living).health = 0.5
    getEco().balance.hours = 200
    studio().undo()
    expect(plant(dead)).toMatchObject({ alive: false, size: 0.2, daysDead: 3 })
    expect(plant(living)).toMatchObject({ alive: true, health: 0.5, size: expect.closeTo(DEMO_PLANT_SIZE, 9) })
    expect(getEco().balance.hours).toBe(0)
  })
  it('una planta sustituida recibe la luz de ahora, no la que mató a la anterior', () => {
    const eco = getEco()
    const ids = Object.keys(eco.plants)
    for (const id of ids) Object.assign(plant(id), { alive: false, health: 0, daysDead: 30, lightAverage: 0 })
    studio().shape({ type: 'renew', ids, size: 0.4 })
    for (const id of ids) expect(plant(id).lightAverage).toBeGreaterThan(0.1)
    expect(eco.diagnoses.map((d) => d.kind)).not.toContain('light-low')
  })
  it('una planta sustituida vuelve a anotar su descomposición si muere otra vez', () => {
    const id = Object.keys(getEco().plants)[0]!
    const die = () => {
      Object.assign(plant(id), { alive: false, health: 0, daysDead: 0 })
      advanceEcosystem(getEco(), studio().design, 8 * 1440)
    }
    die()
    studio().shape({ type: 'renew', ids: [id], size: 0.6 })
    advanceEcosystem(getEco(), studio().design, 1440)
    die()
    expect(getEco().events.filter((e) => e.elementId === id && e.data.stage === 'half')).toHaveLength(2)
  })
  it('reiniciar o abrir otro proyecto borra la proyección', () => {
    useProjection.setState({ status: 'running', result: {} as never })
    studio().load({ name: 'Otra vez', design: studio().design, eco: createEcoState(studio().design), mode: 'experiment', viewHour: 12, clock: { speed: 1, paused: true, queuedMinutes: 0 } })
    expect(useProjection.getState()).toMatchObject({ status: 'idle', result: null })
  })
})

describe('comparación de futuros', () => {
  const design = createDemoDesign()
  const resultAt = (elapsed: number, days: number) => {
    const eco = createEcoState(design, { startMinutes: 540, plantSize: DEMO_PLANT_SIZE })
    advanceEcosystem(eco, design, elapsed)
    const baseline = project(eco, design, { watering: null }, days)
    const altered = project(eco, design, { watering: null, environment: { roomTemperature: 38 } }, days)
    return { scenario: { kind: 'temperature' as const, value: 38 }, days, habit: null, same: false, baseline, altered, measured: eco.history }
  }

  it('lo medido es común, lo previsto arranca donde acaba y no se mezclan', () => {
    for (const [elapsed, days] of [[0, 2], [130, 1], [3 * 1440 + 50, 3], [3 * 1440, 8], [9 * 1440 + 20, 10]] as const) {
      const r = resultAt(elapsed, days)
      const c = compareSeries(r, 'temperature')
      expect(c.window.end).toBe(c.now + days * 1440)
      expect(c.measured.every((p) => p.minutes <= c.now)).toBe(true)
      const future = c.window.daily ? days : days * 24
      expect(c.baseline.filter((p) => p.minutes > c.now)).toHaveLength(future)
      expect(c.altered.filter((p) => p.minutes > c.now)).toHaveLength(future)
      if (c.measured.length) expect(c.baseline[0]).toEqual(c.measured.at(-1))
      if (!c.window.daily) expect(c.measured.at(-1)!.value).toBe(r.measured.temperature.at(-1))
      expect(c.altered.at(-1)!.value!).toBeGreaterThan(c.baseline.at(-1)!.value! + 8)
    }
  })

  it('los sucesos repetidos se cuentan en una línea', () => {
    const { altered } = resultAt(0, 6)
    const groups = groupEvents(altered.events)
    const worse = altered.events.filter((e) => e.kind === 'deterioration')
    expect(worse.length).toBeGreaterThan(1)
    expect(groups.filter((g) => g.first.kind === 'deterioration').reduce((n, g) => n + g.count, 0)).toBe(worse.length)
    expect(new Set(groups.map((g) => `${g.first.kind}${g.first.data.species}${g.first.data.metric}${g.first.data.level}${g.first.data.stage}`)).size).toBe(groups.length)
    for (const g of groups) expect(g.until).toBeGreaterThanOrEqual(g.first.minutes)
  })

  it('resume muertes y el momento en que se separan', () => {
    const r = resultAt(0, 8)
    expect(futureOf(r.altered).health!).toBeLessThan(futureOf(r.baseline).health!)
    expect(divergence(r.altered, r.baseline)!).toBeGreaterThan(540)
    expect(divergence(r.baseline, r.baseline)).toBeNull()
  })
})
