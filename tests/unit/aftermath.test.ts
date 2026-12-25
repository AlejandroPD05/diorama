import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_ENVIRONMENT } from '@/domain/demo'
import { createEcoState, summarize } from '@/ecology'
import type { EcoEvent, PlantState, StressFactor } from '@/ecology/types'
import { beforeReplanting, describeDeaths, readDeaths } from '@/ui/deaths'
import { design, plant } from './ecology/helpers'
import { MemoryStorage } from './storage'

const storage = new MemoryStorage()
let frame: ((time: number) => void) | null = null
vi.stubGlobal('window', Object.assign(new EventTarget(), { localStorage: storage }))
vi.stubGlobal('localStorage', storage)
vi.stubGlobal('requestAnimationFrame', (run: (time: number) => void) => { frame = run; return 1 })
vi.stubGlobal('cancelAnimationFrame', () => { frame = null })

const { useStudio, getEco, startSimulation } = await import('@/state/studio')
const { useEditor } = await import('@/state/editor')
const { useSkip } = await import('@/state/skip')
const studio = () => useStudio.getState()


const garden = design([plant('a', 'fern', -0.6, 0), plant('b', 'fittonia', 0.6, 0), plant('c', 'moss', 0, 0.7)])
const DAY = 1440
const death = (id: string, day: number, factor: StressFactor | 'none'): EcoEvent => ({ id: day, minutes: (day - 1) * DAY + 60, kind: 'death', elementId: id, data: { species: 'fern', factor } })
const states = (n = 3): PlantState[] => Object.values(createEcoState(garden).plants).slice(0, n).map((p) => ({ ...p, alive: false }))
const tell = (events: EcoEvent[], n = 3) => {
  const deaths = readDeaths(events, states(n))
  return deaths && describeDeaths(deaths)
}

describe('de qué murieron', () => {
  it('una sola causa se dice sin rodeos, con sus días', () => {
    expect(tell([death('a', 17, 'drought'), death('b', 19, 'drought')], 2)).toBe('Las 2 plantas murieron entre el día 17 y el 19 por falta de agua.')
    expect(tell([death('a', 17, 'heat'), death('b', 17, 'heat')], 2)).toBe('Las 2 plantas murieron el día 17 por el calor.')
    expect(tell([death('a', 17, 'waterlogging')], 1)).toBe('La planta murió el día 17 por exceso de agua.')
  })
  it('con varias causas nombra la más común', () => {
    expect(tell([death('a', 5, 'cold'), death('b', 9, 'drought'), death('c', 12, 'drought')])).toBe('Las 3 plantas murieron entre el día 5 y el 12, sobre todo por falta de agua.')
  })
  it('si empatan, las nombra todas', () => {
    expect(tell([death('a', 4, 'drought'), death('b', 6, 'cold')], 2)).toBe('Las 2 plantas murieron entre el día 4 y el 6 por falta de agua y el frío.')
    expect(tell([death('a', 4, 'drought'), death('b', 6, 'cold'), death('c', 6, 'none')])).toBe('Las 3 plantas murieron entre el día 4 y el 6, sobre todo por falta de agua y el frío.')
  })
  it('si el registro ha perdido alguna no inventa el primer día, y sin ninguna calla', () => {
    expect(tell([death('b', 9, 'drought')])).toBe('Las 3 plantas han muerto, la última el día 9, sobre todo por falta de agua.')
    expect(tell([death('a', 5, 'none'), death('b', 6, 'none'), death('c', 6, 'none')])).toBe('Las 3 plantas murieron entre el día 5 y el 6.')
    expect(tell([])).toBeNull()
  })
  it('de una planta sustituida cuenta la última muerte, y de una retirada ninguna', () => {
    expect(tell([death('a', 5, 'cold'), death('x', 7, 'cold'), death('a', 30, 'drought')], 1)).toBe('La planta murió el día 30 por falta de agua.')
  })
  it('avisa de lo que hay que corregir antes, y calla cuando ya está bien', () => {
    const summary = summarize(createEcoState(garden), garden)
    const advice = (factor: StressFactor | null, soilMoisture: number, env = DEFAULT_ENVIRONMENT, n = 3, surplusWater = 0.2) => beforeReplanting(states(n), factor ? [factor] : [], { ...summary, soilMoisture, surplusWater }, env)
    expect(advice('drought', 0.08)).toBe('Antes de replantar, riega: si no, les pasará lo mismo.')
    expect(advice('drought', 0.6)).toBeNull()
    expect(advice('waterlogging', 1.2, DEFAULT_ENVIRONMENT, 1)).toBe('Antes de replantar, retira el agua que sobra: si no, le pasará lo mismo.')
    // Sin agua bajo el drenaje no hay nada que retirar: el suelo solo se seca por la tapa.
    expect(advice('waterlogging', 1.2, DEFAULT_ENVIRONMENT, 3, 0)).toBe('Antes de replantar, abre la tapa hasta que se seque el suelo: si no, les pasará lo mismo.')
    expect(advice('heat', 0.1, { ...DEFAULT_ENVIRONMENT, roomTemperature: 38 })).toBe('Antes de replantar, riega y baja la temperatura: si no, les pasará lo mismo.')
    expect(advice('light-low', 0.6, { ...DEFAULT_ENVIRONMENT, lightIntensity: 0.05 })).toBe('Antes de replantar, da más luz: si no, les pasará lo mismo.')
    expect(advice('heat', 0.6)).toBeNull()
  })
})

describe('la última muerte detiene el reloj', () => {
  /** Dibuja fotogramas de un cuarto de segundo. A 100x son cinco pasos cada uno. */
  const play = (frames: number) => {
    const stop = startSimulation()
    let time = performance.now()
    for (let i = 0; i < frames; i++) frame!(time += 250)
    stop()
  }
  const doom = (ids: string[]) => {
    for (const id of ids) Object.assign(getEco().plants[id]!, { health: 1e-9, hydration: 0 })
    for (const c in getEco().cells.soilWater) getEco().cells.soilWater[c] = 0
  }
  const living = () => Object.values(getEco().plants).filter((p) => p.alive).length
  beforeEach(() => {
    studio().load({ name: 'Prueba', design: garden, eco: createEcoState(garden, { startMinutes: 540 }), mode: 'ecosystem', viewHour: 12, clock: { speed: 100, paused: false, queuedMinutes: 0 } })
    useEditor.getState().reset()
  })

  it('una vez y diciendo por qué; con plantas vivas sigue, y tras reanudar también', () => {
    doom(['a', 'b'])
    play(3)
    expect(living()).toBe(1)
    expect(studio().paused).toBe(false)
    doom(['c'])
    play(3)
    expect(living()).toBe(0)
    expect(studio().paused).toBe(true)
    expect(useEditor.getState().notice?.text).toBe('Ha muerto la última planta y el tiempo queda en pausa. El panel Ecosistema explica por qué.')
    useEditor.getState().dismissNotice()
    studio().setPaused(false)
    const { minutes } = getEco()
    play(10)
    expect(getEco().minutes).toBeGreaterThan(minutes)
    expect(studio().paused).toBe(false)
    expect(useEditor.getState().notice).toBeNull()
  })

  it('abrir un terrario sin vida o quitar la última planta no lo detiene', () => {
    const eco = getEco()
    for (const p of Object.values(eco.plants)) Object.assign(p, { alive: false, health: 0, daysDead: 2 })
    studio().load({ name: 'Seco', design: garden, eco, mode: 'ecosystem', viewHour: 12, clock: { speed: 100, paused: false, queuedMinutes: 0 } })
    play(3)
    expect(studio().paused).toBe(false)
    studio().shape({ type: 'renew', ids: ['a', 'b', 'c'], size: 0.4 })
    expect(living()).toBe(3)
    studio().edit({ ...garden, elements: [] })
    play(3)
    expect(studio().paused).toBe(false)
    expect(useEditor.getState().notice).toBeNull()
  })

  it('en un avance que siguió tras la primera muerte, la última lo detiene y lo cuenta el resumen', () => {
    studio().skipDays(3)
    doom(['a'])
    play(2)
    expect(useSkip.getState().report?.stop?.plant).toBe('a')
    studio().continueSkip()
    doom(['b', 'c'])
    play(2)
    expect(living()).toBe(0)
    expect(useSkip.getState().report).toMatchObject({ stop: { plant: 'b' }, deaths: ['fittonia', 'moss'] })
    expect(useSkip.getState().report!.remaining).toBeGreaterThan(0)
    expect(studio().paused).toBe(true)
    expect(useEditor.getState().notice).toBeNull()
  })
})
