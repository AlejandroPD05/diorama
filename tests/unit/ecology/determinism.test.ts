import { describe, expect, it } from 'vitest'
import { createDemoDesign, DEMO_PLANT_SIZE } from '@/domain/demo'
import { sculptTerrain } from '@/domain/terrain'
import { advanceEcosystem, applyEcoAction, createEcoState, type EcoState, stepEcosystem, syncEcoState } from '@/ecology'
import { DAY, design, plant, pond, waterError } from './helpers'

const clone = (s: EcoState): EcoState => JSON.parse(JSON.stringify(s))
const demo = () => createDemoDesign()

describe('determinismo', () => {
  it('misma semilla y estado dan exactamente el mismo resultado', () => {
    const run = () => {
      const d = demo()
      const s = createEcoState(d, { plantSize: DEMO_PLANT_SIZE })
      advanceEcosystem(s, d, 12 * DAY)
      applyEcoAction(s, d, { type: 'water', liters: 0.1, x: 0, z: 0, radius: 0.4 })
      advanceEcosystem(s, d, 6 * DAY)
      return s
    }
    const a = run()
    expect(a.fungi.length).toBeGreaterThan(0)
    expect(run()).toEqual(a)
  })

  it('otra semilla da otro resultado', () => {
    const run = (seed: number) => {
      const d = { ...design([plant('f', 'fern', 0, 0)]), seed }
      const s = createEcoState(d)
      advanceEcosystem(s, d, DAY)
      return s.cells.soilWater
    }
    expect(run(1)).not.toEqual(run(2))
  })

  it('guardar y cargar a mitad continúa idéntico, también con el diseño reconstruido', () => {
    const d = demo()
    const s = createEcoState(d, { plantSize: DEMO_PLANT_SIZE })
    advanceEcosystem(s, d, 9 * DAY + 370)
    const restored = clone(s)
    expect(restored).toEqual(s)
    const restoredDesign = JSON.parse(JSON.stringify(d)) as typeof d
    advanceEcosystem(s, d, 9 * DAY)
    advanceEcosystem(restored, restoredDesign, 9 * DAY)
    expect(restored).toEqual(s)
  })

  it('el tamaño de los tramos no altera el resultado', () => {
    const d = demo()
    const whole = createEcoState(d, { plantSize: DEMO_PLANT_SIZE })
    const chunks = clone(whole)
    const single = clone(whole)
    advanceEcosystem(whole, d, 4 * DAY)
    for (let m = 0; m < 4 * DAY; m += 160) advanceEcosystem(chunks, d, 160)
    for (let i = 0; i < 4 * 144; i++) stepEcosystem(single, d)
    expect(chunks).toEqual(whole)
    expect(single).toEqual(whole)
  })

  it('dos simulaciones intercaladas del mismo diseño no se contaminan', () => {
    const d = demo()
    const alone = createEcoState(d, { plantSize: 0.5 })
    const a = clone(alone)
    const other = createEcoState(d, { plantSize: 0.9 })
    advanceEcosystem(alone, d, 2 * DAY)
    for (let i = 0; i < 288; i++) {
      stepEcosystem(a, d)
      stepEcosystem(other, d)
    }
    expect(a).toEqual(alone)
  })
})

describe('syncEcoState', () => {
  const base = design([plant('a', 'fern', -0.5, 0), plant('b', 'moss', 0.5, 0), pond('w', 0, 0.8)], {}, { relief: 0.15 })

  it('conserva lo que sigue, retira lo borrado y da de alta lo nuevo', () => {
    const s = createEcoState(base)
    advanceEcosystem(s, base, 5 * DAY)
    const kept = structuredClone(s.plants.a)
    const minutes = s.minutes
    const next = { ...base, elements: [plant('a', 'fern', -0.4, 0.1), plant('c', 'climber', 0.6, -0.4), pond('w2', 0.2, 0.7)] }
    syncEcoState(s, next)
    expect(s.plants.a).toMatchObject({ size: kept.size, health: kept.health, ageDays: kept.ageDays, lightAverage: kept.lightAverage })
    expect(Object.keys(s.plants).sort()).toEqual(['a', 'c'])
    expect(Object.keys(s.ponds)).toEqual(['w2'])
    expect(s.plants.c.lightAverage).toBeGreaterThan(0)
    expect(s.minutes).toBe(minutes)
    expect(waterError(s)).toBeLessThan(1e-12)
  })

  it('sin cambios en el diseño no altera agua, nutrientes ni plantas', () => {
    const s = createEcoState(base)
    advanceEcosystem(s, base, 2 * DAY)
    const before = clone(s)
    syncEcoState(s, { ...base })
    expect(s.cells.soilWater).toEqual(before.cells.soilWater)
    expect(s.cells.nutrients).toEqual(before.cells.nutrients)
    expect(s.ponds).toEqual(before.ponds)
    expect(s.air.vapor).toBeCloseTo(before.air.vapor, 12)
    expect(s.plants.a.size).toBe(before.plants.a.size)
  })

  it('mantiene el balance al modelar, cambiar capas y cambiar de recipiente, y sigue simulando', () => {
    const s = createEcoState(base)
    const edits = [
      { ...base, terrain: sculptTerrain(base.terrain, 0, 0, 0.8, 0.4, -0.4, 0.8) },
      { ...base, terrain: sculptTerrain(base.terrain, 0, 0, 0.8, -0.6, -0.6, 0.8) },
      { ...base, substrate: [] },
      { ...base, container: 'box' as const },
      { ...base, container: 'sphere' as const },
      base,
    ]
    for (const next of edits) {
      syncEcoState(s, next)
      expect(waterError(s)).toBeLessThan(1e-9)
      expect(s.cells.active.length).toBe(256)
      advanceEcosystem(s, next, DAY)
      expect(waterError(s)).toBeLessThan(1e-9)
    }
  })
})
