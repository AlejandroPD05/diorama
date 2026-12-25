import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BIOME_IDS } from '@/domain/biomes'
import { createDemoDesign, DEMO_PLANT_SIZE } from '@/domain/demo'
import type { DioramaDesign } from '@/domain/types'
import { createEcoState } from '@/ecology'
import { pushEvent } from '@/ecology/events'
import type { EcoState } from '@/ecology/types'
import { describeSkip } from '@/ui/skip'
import { milestoneProgress, milestones, nextMilestone } from '@/ui/modes/streak'
import { MemoryStorage } from './storage'

const storage = new MemoryStorage()
let frame: ((time: number) => void) | null = null
vi.stubGlobal('window', Object.assign(new EventTarget(), { localStorage: storage }))
vi.stubGlobal('localStorage', storage)
vi.stubGlobal('requestAnimationFrame', (run: (time: number) => void) => { frame = run; return 1 })
vi.stubGlobal('cancelAnimationFrame', () => { frame = null })
vi.setConfig({ testTimeout: 60_000 })

const { useStudio, getEco, clock, startSimulation } = await import('@/state/studio')
const { useEditor } = await import('@/state/editor')
const { beginSkip, clearSkip, endSkip, followSkip, useSkip } = await import('@/state/skip')
const studio = () => useStudio.getState()
const report = () => useSkip.getState().report!
const DAY = 1440
const demo = (design = createDemoDesign()) => ({ design, eco: createEcoState(design, { startMinutes: 540, plantSize: DEMO_PLANT_SIZE }) })

function open({ design, eco }: { design: DioramaDesign; eco: EcoState }, queuedMinutes = 0) {
  studio().load({ name: 'Prueba', design, eco, mode: 'ecosystem', viewHour: 12, clock: { speed: 1, paused: true, queuedMinutes } })
  useEditor.getState().reset()
}
/** Dibuja fotogramas hasta que se cumpla la condición. */
function play(done: () => boolean, limit = 20_000) {
  const stop = startSimulation()
  let time = performance.now()
  for (let i = 0; i < limit && !done(); i++) frame!(time += 16)
  stop()
  expect(done()).toBe(true)
}
const settled = () => useSkip.getState().target === null

/** Sin una gota: enseguida falta agua. */
function dry() {
  const { design, eco } = demo()
  eco.cells.soilWater = eco.cells.soilWater.map(() => 0)
  eco.drainageWater = 0
  for (const id of Object.keys(eco.ponds)) eco.ponds[id] = 0
  return { design, eco }
}

describe('resumen de un salto', () => {
  beforeEach(clearSkip)

  it('cuenta plantas distintas, setas, muertes y la marca de equilibrio, aunque el registro se vacíe por detrás', () => {
    const { eco } = demo()
    // La que ha muerto ya se cuenta aparte: empeora la que sigue viva.
    const alive = Object.keys(eco.plants)[0]!
    pushEvent(eco, 'new-leaf', { species: 'fern' }, 'antes')
    beginSkip(eco, 0.33, eco.minutes + 7 * DAY, false)
    pushEvent(eco, 'new-leaf', { species: 'fern' }, 'a')
    pushEvent(eco, 'fungi', {})
    expect(followSkip(eco)).toBeNull()
    for (let i = 0; i < 500; i++) pushEvent(eco, 'new-leaf', { species: 'fern' }, 'b')
    pushEvent(eco, 'deterioration', { species: 'fern', health: 0.5, factor: 'heat' }, alive)
    pushEvent(eco, 'deterioration', { species: 'fittonia', health: 0.2, factor: 'drought' }, 'b')
    pushEvent(eco, 'death', { species: 'fittonia', factor: 'drought' }, 'b')
    pushEvent(eco, 'balance', { stage: 'reached', days: 30 })
    expect(followSkip(eco)).toBeNull()
    eco.minutes += 7 * DAY
    endSkip(eco, 0.18, null, 0, true)
    expect(report()).toMatchObject({ leafy: 2, fungi: true, deaths: ['fittonia'], reached: 30, worst: { species: 'fern', factor: 'heat' }, stop: null })
    expect(describeSkip(report()).replaceAll('\u00a0', ' ')).toBe(
      'Del día 1 al 8: hojas nuevas en 2 plantas, han salido setas, ha muerto 1 planta (fittonia). Helecho empeora: pasa calor. El suelo baja del 33 al 18 %. 30 días en equilibrio: tu terrario se vale solo.')
  })

  it('no presume de una marca de equilibrio que se perdió por el camino', () => {
    const { eco } = demo()
    beginSkip(eco, 0.4, eco.minutes)
    pushEvent(eco, 'balance', { stage: 'reached', days: 7 })
    pushEvent(eco, 'balance', { stage: 'lost', days: 9, cause: 'soil-drying' })
    followSkip(eco)
    endSkip(eco, 0.1, null, 0, true)
    expect(report().reached).toBeNull()
  })

  it('sin nada que contar lo dice, y sin sustrato no habla del suelo', () => {
    const { eco } = demo()
    beginSkip(eco, null, eco.minutes)
    endSkip(eco, null, null, 0, false)
    expect(describeSkip(report())).toBe('El día 1: sin novedades.')
  })
})

describe('avanzar días', () => {
  it.each(BIOME_IDS)('la demostración sana (%s) avanza siete días justos y lo cuenta', (biome) => {
    open(demo(createDemoDesign(biome)))
    const before = getEco().minutes
    studio().skipDays(7)
    expect(useSkip.getState()).toMatchObject({ target: before + 7 * DAY, report: null })
    play(settled)
    expect(getEco().minutes).toBe(before + 7 * DAY)
    expect(report()).toMatchObject({ from: before, to: before + 7 * DAY, stop: null, remaining: 0 })
    expect(studio().paused).toBe(true)
  })

  it('pulsar varias veces solo aleja la meta, y detenerlo lo para en el acto y deja el reloj en pausa', () => {
    open(demo())
    studio().setPaused(false)
    const before = getEco().minutes
    for (let i = 0; i < 6; i++) studio().skipDays(7)
    expect(useSkip.getState().target).toBe(before + 42 * DAY)
    play(() => getEco().minutes > before + DAY)
    // El botón del reloj, durante un avance, lo detiene.
    studio().togglePlay()
    const at = getEco().minutes
    expect(clock.queuedMinutes).toBe(0)
    expect(studio().paused).toBe(true)
    expect(report()).toMatchObject({ from: before, to: at, stop: null })
    let frames = 0
    play(() => ++frames > 60)
    expect(getEco().minutes).toBe(at)
    studio().togglePlay()
    expect(studio().paused).toBe(false)
  })

  it('se detiene ante el primer problema grave o la primera muerte, y al seguir termina lo pedido', () => {
    open(dry())
    studio().setPaused(false)
    const goal = getEco().minutes + 28 * DAY
    studio().skipDays(28)
    play(settled)
    expect(getEco().minutes).toBeLessThan(goal)
    expect(report().stop).not.toBeNull()
    expect(report().remaining).toBe(goal - getEco().minutes)
    expect(describeSkip(report())).toMatch(/^Me he parado el día \d+: /)
    // El aviso llegaría tarde si el tiempo siguiera corriendo.
    expect(studio().paused).toBe(true)
    let stops = 0
    while (report().remaining) {
      const { from } = report()
      studio().continueSkip()
      expect(useSkip.getState().target).toBe(goal)
      expect(studio().paused).toBe(false)
      play(settled)
      expect(report().from).toBeGreaterThan(from)
      expect(++stops).toBeLessThan(8)
    }
    expect(getEco().minutes).toBe(goal)
    expect(Object.values(getEco().plants).some((p) => !p.alive)).toBe(true)
  })

  it('un problema grave que ya estaba no lo detiene', () => {
    const { eco } = demo()
    const drought = { kind: 'drought', severity: 'critical', since: 0, seen: 0, plants: ['a'], data: {} } as const
    eco.diagnoses = [{ ...drought, plants: ['a'] }]
    clearSkip()
    beginSkip(eco, 0.1, eco.minutes)
    expect(followSkip(eco)).toBeNull()
    eco.diagnoses.push({ ...drought, kind: 'heat', plants: ['b'] })
    expect(followSkip(eco)).toEqual({ cause: 'heat', plant: 'b' })
  })

  it('lo pendiente al guardar continúa al abrir, y otro terrario o el modo creativo lo olvidan', () => {
    open(demo(), 2 * DAY)
    expect(useSkip.getState().target).toBe(getEco().minutes + 2 * DAY)
    studio().setMode('creative')
    expect(useSkip.getState()).toMatchObject({ target: null, report: null })
    studio().setMode('ecosystem')
    studio().skipDays(1)
    play(settled)
    expect(report()).not.toBeNull()
    open(demo())
    expect(useSkip.getState()).toMatchObject({ target: null, report: null })
  })
})

describe('marcas de equilibrio', () => {
  it('se avisa al cumplirlas con el reloj en marcha; durante un salto lo cuenta el resumen', () => {
    const near = () => {
      const { design, eco } = demo()
      eco.balance = { hours: 7 * 24 - 2, best: 7 * 24 - 2 }
      return { design, eco }
    }
    open(near())
    studio().setSpeed(100)
    play(() => getEco().balance.hours > 7 * 24)
    studio().refresh()
    expect(useEditor.getState().notice).toMatchObject({ tone: 'info', text: '7 días en equilibrio. Tu terrario se vale solo.' })

    open(near())
    expect(useEditor.getState().notice).toBeNull()
    studio().skipDays(1)
    play(settled)
    expect(report().reached).toBe(7)
    studio().refresh()
    expect(useEditor.getState().notice).toBeNull()
  })

  it('la barra va de una marca a la siguiente en vez de encogerse al cumplir una', () => {
    expect(nextMilestone(29 * 24)).toBe(30)
    expect(milestoneProgress(29 * 24)).toBeCloseTo(22 / 23)
    expect(nextMilestone(30 * 24)).toBe(90)
    expect(milestoneProgress(30 * 24)).toBe(0)
    expect(milestoneProgress(31 * 24)).toBeCloseTo(1 / 60)
    expect(milestoneProgress(400 * 24)).toBe(1)
    expect(milestones(31 * 24).map((m) => m.reached)).toEqual([true, true, false, false, false])
  })
})
