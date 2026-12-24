import { describe, expect, it } from 'vitest'
import { createDemoDesign, DEMO_PLANT_SIZE } from '@/domain/demo'
import { advanceEcosystem, createEcoState, summarize } from '@/ecology'
import { gridFor } from '@/ecology/grid'
import { activeCells, DAY, design, mean, observe, plant, rock } from './helpers'

describe('ecosistema de demostración', () => {
  it('sin regar sigue sano 30 días, crece de forma visible y conserva la mayoría de plantas a los 60', () => {
    const d = createDemoDesign()
    const s = createEcoState(d, { plantSize: DEMO_PLANT_SIZE })
    advanceEcosystem(s, d, 30 * DAY)
    const month = summarize(s, d)
    expect(month.plantHealth).toBeGreaterThan(0.75)
    expect(month.aliveCount).toBe(month.plantCount)
    expect(mean(Object.values(s.plants).map((p) => p.size))).toBeGreaterThan(DEMO_PLANT_SIZE * 1.1)
    advanceEcosystem(s, d, 30 * DAY)
    const end = summarize(s, d)
    expect(end.aliveCount).toBeGreaterThan(end.plantCount * 0.8)
    expect(end.soilMoisture).toBeLessThan(month.soilMoisture)
  })

  it('la condensación es intermitente: vaho de madrugada, cristal casi limpio por la tarde', () => {
    const d = createDemoDesign()
    const s = createEcoState(d, { plantSize: DEMO_PLANT_SIZE })
    advanceEcosystem(s, d, DAY)
    const at = new Map<number, number[]>()
    observe(s, d, 10, () => {
      const hour = (s.minutes % DAY) / 60
      if (Number.isInteger(hour)) at.set(hour, [...(at.get(hour) ?? []), s.condensation])
    })
    expect(Math.min(...at.get(6)!)).toBeGreaterThan(0.4)
    expect(Math.max(...at.get(14)!)).toBeLessThan(0.15)
    // Se repite cada día, no es un transitorio inicial.
    expect(at.get(6)).toHaveLength(10)
  })

  it('las condiciones locales difieren entre zonas', () => {
    const d = createDemoDesign()
    const s = createEcoState(d, { plantSize: DEMO_PLANT_SIZE, startMinutes: 6 * 60 })
    advanceEcosystem(s, d, 5 * DAY + 7 * 60)
    const cells = activeCells(s)
    const spread = (field: number[]) => {
      const values = cells.map((c) => field[c])
      return Math.max(...values) - Math.min(...values)
    }
    expect(spread(s.cells.light)).toBeGreaterThan(0.3)
    expect(spread(s.cells.temperature)).toBeGreaterThan(0.5)
    expect(spread(s.cells.humidity)).toBeGreaterThan(0.01)
    expect(spread(s.cells.soilWater.map((w, c) => w / (s.cells.soilCapacity[c] || 1)))).toBeGreaterThan(0.05)
    // Las zonas más cubiertas reciben menos luz que las despejadas.
    const grid = gridFor(d)
    const covered = cells.filter((c) => s.cells.cover[c] > 1 && grid.objectTransmission[c] === 1)
    const open = cells.filter((c) => s.cells.cover[c] < 0.1 && grid.objectTransmission[c] === 1)
    expect(mean(covered.map((c) => s.cells.light[c]))).toBeLessThan(mean(open.map((c) => s.cells.light[c])))
  })

  it('a mediodía el claro está más caliente que la sombra', () => {
    const d = design([plant('t', 'climber', -0.7, 0), plant('u', 'fern', -0.7, 0.2), rock('r', -0.7, -0.4, 1.3)], { temperatureSwing: 0 })
    const s = createEcoState(d, { plantSize: 0.95, startMinutes: 0 })
    advanceEcosystem(s, d, 14 * 60)
    const grid = gridFor(d)
    const near = (x: number) => mean(activeCells(s).filter((c) => Math.hypot(grid.x[c] - x, grid.z[c]) < 0.3).map((c) => s.cells.temperature[c]))
    expect(near(0.7)).toBeGreaterThan(near(-0.7))
  })
})
