import { describe, expect, it } from 'vitest'
import { OBSTACLES } from '@/ecology/params'
import type { SubstrateLayer } from '@/domain/types'
import { advanceEcosystem, applyEcoAction, createEcoState, summarize, syncEcoState } from '@/ecology'
import { fungalSuitability } from '@/ecology/fungi'
import { gridFor } from '@/ecology/grid'
import { activeCells, DAY, design, observe, plant, pond, rock } from './helpers'

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)
const SAND: SubstrateLayer[] = [{ material: 'gravel', thickness: 0.2 }, { material: 'sand', thickness: 0.5 }]

describe('nutrientes', () => {
  it('la descomposición convierte materia orgánica en nutrientes, sin crear materia', () => {
    const d = design([], { ventilation: 0 })
    const s = createEcoState(d)
    const organic = sum(s.cells.organic)
    const nutrients = sum(s.cells.nutrients)
    advanceEcosystem(s, d, 20 * DAY)
    const consumed = organic - sum(s.cells.organic)
    const gained = sum(s.cells.nutrients) - nutrients
    expect(gained).toBeGreaterThan(0)
    expect(gained).toBeLessThan(consumed)
  })

  it('descomponer es más lento en frío y en seco, y más rápido con hongos', () => {
    const remaining = (roomTemperature: number, moisture: number, fungi: number) => {
      const d = design([], { ventilation: 0, roomTemperature })
      const s = createEcoState(d)
      s.cells.soilWater = s.cells.soilCapacity.map((c) => c * moisture)
      s.drainageWater = 0
      s.cells.fungi = s.cells.active.map((a) => a * fungi)
      const before = sum(s.cells.organic)
      advanceEcosystem(s, d, 2 * DAY)
      return sum(s.cells.organic) / before
    }
    const reference = remaining(22, 0.6, 0)
    expect(remaining(8, 0.6, 0)).toBeGreaterThan(reference)
    expect(remaining(22, 0.12, 0)).toBeGreaterThan(reference)
    expect(remaining(22, 0.6, 0.9)).toBeLessThan(reference)
  })

  it('una plantación densa agota el suelo más que una sola planta, y abonar lo repone', () => {
    const many = Array.from({ length: 10 }, (_, i) => plant(`p${i}`, 'climber', Math.cos(i) * 0.6, Math.sin(i) * 0.6))
    const run = (elements: typeof many) => {
      const d = design(elements, { ventilation: 0 })
      const s = createEcoState(d, { plantSize: 0.7 })
      advanceEcosystem(s, d, 30 * DAY)
      return { s, d }
    }
    const dense = run(many)
    const single = run(many.slice(0, 1))
    const level = summarize(dense.s, dense.d).nutrients
    expect(level).toBeLessThan(summarize(single.s, single.d).nutrients)
    applyEcoAction(dense.s, dense.d, { type: 'fertilize', units: 5 })
    expect(summarize(dense.s, dense.d).nutrients).toBeGreaterThan(level)
  })

  it('en arena pobre el factor limitante es la falta de nutrientes', () => {
    const d = design([plant('f', 'fern', 0, 0)], { ventilation: 0 }, { substrate: SAND })
    const s = createEcoState(d)
    advanceEcosystem(s, d, 5 * DAY)
    expect(s.plants.f.limiting).toBe('nutrients')
  })
})

describe('hongos', () => {
  const shade = { lightIntensity: 0.3, ventilation: 0 }

  it('aparecen con humedad y materia orgánica, crecen y la consumen', () => {
    const d = design([], shade)
    const s = createEcoState(d)
    let most = 0
    let biggest = 0
    observe(s, d, 30, () => {
      most = Math.max(most, s.fungi.length)
      for (const b of s.fungi) biggest = Math.max(biggest, b.size)
    })
    expect(most).toBeGreaterThan(0)
    expect(most).toBeLessThanOrEqual(24)
    expect(biggest).toBeGreaterThan(0.4)
    expect(s.events.some((e) => e.kind === 'fungi')).toBe(true)
  })

  it('no aparecen sin materia orgánica ni en seco', () => {
    const sterile = design([], shade, { substrate: SAND })
    const a = createEcoState(sterile)
    const dry = design([], shade)
    const b = createEcoState(dry)
    b.cells.soilWater = b.cells.soilWater.map((w) => w * 0.25)
    b.drainageWater = 0
    for (const [s, d] of [[a, sterile], [b, dry]] as const) {
      const before = Math.max(...s.cells.fungi)
      let bodies = 0
      observe(s, d, 30, () => { bodies += s.fungi.length })
      expect(bodies).toBe(0)
      expect(Math.max(...s.cells.fungi)).toBeLessThan(before)
    }
  })

  it('la idoneidad cae a cero si falta cualquiera de las condiciones', () => {
    const d = design([], shade)
    const grid = gridFor(d)
    const s = createEcoState(d)
    const c = activeCells(s)[40]
    s.cells.organic[c] = grid.cellArea * 2
    s.cells.temperature[c] = 20
    expect(fungalSuitability(s, grid, c)).toBeGreaterThan(0.5)
    for (const change of [{ organic: 0 }, { soilWater: 0 }, { temperature: 1 }, { temperature: 40 }, { light: 1 }]) {
      const altered = structuredClone(s)
      for (const [field, value] of Object.entries(change)) altered.cells[field as 'organic'][c] = value
      expect(fungalSuitability(altered, grid, c)).toBe(0)
    }
  })

  it('nunca asoman dentro de una roca o del agua, y el suceso apunta a la seta', () => {
    const obstacles = [rock('r', -0.4, 0, 2.2), rock('r2', 0.7, -0.5, 1.8), pond('w', 0.4, 0.7, 0.45)]
    const d = design(obstacles, shade, { substrate: [{ material: 'gravel', thickness: 0.2 }, { material: 'organic', thickness: 0.4 }] })
    const s = createEcoState(d)
    const blocked = (x: number, z: number) => obstacles.some((e) =>
      Math.hypot(e.x - x, e.z - z) < (e.category === 'water' ? e.scale : OBSTACLES.boulder.radius * e.scale))
    const born = new Map<string | number, { x: number; z: number }>()
    let covered = 0
    observe(s, d, 30, () => {
      for (const b of s.fungi) {
        if (!born.has(b.id)) born.set(b.id, { x: b.x, z: b.z })
        if (blocked(b.x, b.z)) throw new Error(`seta enterrada en ${b.x}, ${b.z}`)
      }
      if (covered > 0 || s.fungi.length === 0) return
      // Colocar una roca encima también retira la seta.
      const { id, x, z } = s.fungi[0]
      const edited = structuredClone(s)
      syncEcoState(edited, { ...d, elements: [...obstacles, rock('encima', x, z, 0.8)] })
      expect(edited.fungi.some((b) => b.id === id)).toBe(false)
      covered++
    })
    expect(born.size).toBeGreaterThan(5)
    expect(covered).toBe(1)
    const events = s.events.filter((e) => e.kind === 'fungi')
    expect(events.length).toBeGreaterThan(2)
    for (const e of events) expect({ x: e.data.x, z: e.data.z }).toEqual(born.get(e.data.fungusId))
  })

  it('se marchitan y desaparecen cuando el suelo se seca', () => {
    const d = design([], shade)
    const s = createEcoState(d)
    advanceEcosystem(s, d, 20 * DAY)
    expect(s.fungi.length).toBeGreaterThan(0)
    s.cells.soilWater = s.cells.soilWater.map((w) => w * 0.1)
    s.drainageWater = 0
    advanceEcosystem(s, d, 25 * DAY)
    expect(s.fungi).toEqual([])
  })
})
