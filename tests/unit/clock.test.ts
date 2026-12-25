import { describe, expect, it } from 'vitest'
import { STEP_MINUTES } from '@/ecology/types'
import { SIM_MINUTES_PER_SECOND, SimulationClock } from '@/state/clock'

function run(clock: SimulationClock, seconds: number, fps: number) {
  let steps = 0
  for (let i = 0; i < seconds * fps; i++) clock.tick(1 / fps, () => steps++)
  return steps
}
const frozen = () => new SimulationClock({ now: () => 0 })

describe('SimulationClock', () => {
  it('da los mismos pasos a cualquier frecuencia de renderizado', () => {
    const counts = [24, 30, 60, 144].map((fps) => run(frozen(), 60, fps))
    expect(new Set(counts).size).toBe(1)
    expect(counts[0]).toBe((60 * SIM_MINUTES_PER_SECOND) / STEP_MINUTES)
  })

  it('en pausa no avanza', () => {
    const c = frozen()
    c.paused = true
    expect(run(c, 60, 60)).toBe(0)
  })

  it('las velocidades multiplican los pasos', () => {
    const at = (speed: 1 | 5 | 20 | 100) => {
      const c = frozen()
      c.speed = speed
      return run(c, 30, 60)
    }
    expect(at(5)).toBe(at(1) * 5)
    expect(at(20)).toBe(at(1) * 20)
    expect(at(100)).toBe(at(1) * 100)
  })

  it('avanzar un día da exactamente 144 pasos, también en pausa', () => {
    const c = frozen()
    c.paused = true
    c.skip(1440)
    expect(run(c, 1, 60)).toBe(1440 / STEP_MINUTES)
    expect(c.queuedMinutes).toBe(0)
  })

  it('renunciar a lo pedido lo detiene en el acto, sin tocar la pausa ni perder el paso a medias', () => {
    const c = new SimulationClock({ now: () => 0 })
    c.speed = 100
    c.skip(1440)
    // Un paso por fotograma: mientras tanto el reloj acumula su propio tiempo.
    let t = 0
    const busy = new SimulationClock({ budgetMs: 1, now: () => t })
    busy.speed = 100
    busy.skip(1440)
    for (let i = 0; i < 60; i++) busy.tick(1 / 60, () => { t += 1 })
    for (const each of [c, busy]) {
      each.cancelSkip()
      expect(each.queuedMinutes).toBe(0)
      expect(each.paused).toBe(false)
      expect(each.tick(0, () => undefined)).toBe(0)
    }
    c.speed = 1
    expect(run(c, 60, 60)).toBe((60 * SIM_MINUTES_PER_SECOND) / STEP_MINUTES)
  })

  it('con el reloj en marcha, avanzar un día tampoco se pasa', () => {
    const c = new SimulationClock({ now: () => 0 })
    c.speed = 100
    c.skip(1440)
    let steps = 0
    c.tick(0.25, () => steps++)
    expect(steps).toBe(144)
  })
  it('reparte el trabajo si agota el presupuesto, sin perder pasos', () => {
    let t = 0
    const c = new SimulationClock({ budgetMs: 5, now: () => t })
    c.paused = true
    c.skip(1440)
    let steps = 0
    const first = c.tick(1 / 60, () => { steps++; t += 1 })
    expect(first).toBe(5)
    for (let i = 0; i < 100; i++) c.tick(1 / 60, () => { steps++; t += 1 })
    expect(steps).toBe(144)
  })
})
