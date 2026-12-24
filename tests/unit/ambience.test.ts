import { describe, expect, it } from 'vitest'
import { ambienceOf, type Surroundings } from '@/audio/ambience'

const at = (hour: number, patch: Partial<Surroundings> = {}) =>
  ambienceOf({ minutes: hour * 60, photoperiod: 12, ventilation: 0, biome: 'tropical', temperature: 22, condensation: 0, pondWater: 0, isopods: 0, ...patch })

describe('sonido ambiental', () => {
  it('de día cantan pájaros y de noche grillos', () => {
    expect(at(9).birds).toBeGreaterThan(2)
    expect(at(9).crickets).toBe(0)
    expect(at(1).birds).toBe(0)
    expect(at(1).crickets).toBe(1)
    expect(at(8).birds).toBeGreaterThan(at(13).birds)
  })
  it('los grillos cantan más deprisa con calor y callan con frío', () => {
    expect(at(1, { temperature: 28 }).chirps).toBeGreaterThan(at(1, { temperature: 18 }).chirps)
    expect(at(1, { temperature: 4 }).crickets).toBe(0)
  })
  it('sin agua ni fauna no hay gotas, charca ni pisadas', () => {
    expect(at(1)).toMatchObject({ drips: 0, babble: 0, rustles: 0 })
    const wet = at(1, { condensation: 0.9, pondWater: 0.2, isopods: 30 })
    expect(wet.drips).toBeGreaterThan(10)
    expect(wet.babble).toBeCloseTo(0.5)
    expect(wet.rustles).toBeGreaterThan(at(13, { isopods: 30 }).rustles)
  })
  it('con la tapa abierta entra más aire', () => {
    expect(at(12, { ventilation: 1 }).air).toBeGreaterThan(at(12).air)
  })
})
