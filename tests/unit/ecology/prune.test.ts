import { describe, expect, it } from 'vitest'
import { BIOME_IDS, BIOMES, type BiomeId } from '@/domain/biomes'
import { createDemoDesign, DEMO_PLANT_SIZE } from '@/domain/demo'
import type { DioramaDesign } from '@/domain/types'
import { advanceEcosystem, applyEcoAction, balanceBreaker, canPrune, createEcoState, type EcoState, fertilizerUnits, totalWater } from '@/ecology'
import { gridFor } from '@/ecology/grid'
import { biomass } from '@/ecology/nutrients'
import { DAY, design, plant, waterError } from './helpers'

const total = (values: readonly number[]) => values.reduce((a, b) => a + b, 0)

describe('podar', () => {
  it('lleva al suelo justo la biomasa que quita y no toca ni el agua ni la racha', () => {
    const d = createDemoDesign()
    const s = createEcoState(d, { plantSize: DEMO_PLANT_SIZE })
    advanceEcosystem(s, d, 20 * DAY)
    s.balance.hours = 100
    const grid = gridFor(d)
    const mass = () => total(grid.plants.map((g) => biomass(g, s.plants[g.id]!.size)))
    const ids = Object.values(s.plants).filter((p) => p.species !== 'moss').map((p) => p.id)
    const before = { mass: mass(), organic: total(s.cells.organic), water: totalWater(s), plants: structuredClone(s.plants) }
    applyEcoAction(s, d, { type: 'prune', ids })
    expect(before.mass - mass()).toBeGreaterThan(1)
    expect(total(s.cells.organic) - before.organic).toBeCloseTo(before.mass - mass(), 9)
    expect(totalWater(s)).toBe(before.water)
    expect(waterError(s)).toBeLessThan(1e-9)
    expect(s.balance.hours).toBe(100)
    for (const p of Object.values(s.plants)) {
      const old = before.plants[p.id]!
      // A las demás solo puede aliviarles la tensión, que se recalcula al momento.
      if (!ids.includes(p.id)) expect({ ...p, stress: 0, limiting: null }).toEqual({ ...old, stress: 0, limiting: null })
      else {
        expect(p.size).toBeCloseTo(old.size * 0.65, 12)
        expect(p.spread).toBeCloseTo(old.spread * 0.35, 12)
        expect(p.leaves).toBeLessThanOrEqual(old.leaves)
        expect(p.health).toBe(old.health)
      }
    }
    const noted = s.events.filter((e) => e.kind === 'pruning')
    expect(noted.map((e) => e.elementId)).toEqual(ids)
    expect(noted[0]!.data).toMatchObject({ species: before.plants[ids[0]!]!.species, before: before.plants[ids[0]!]!.size, after: s.plants[ids[0]!]!.size })
  })

  it('no recorta suculentas, plantas pequeñas ni muertas', () => {
    const d = design([plant('c', 'cactus', -0.6, 0), plant('e', 'echeveria', 0.6, 0), plant('f', 'fern', 0, 0.6), plant('h', 'fern', 0, -0.6)])
    const s = createEcoState(d, { plantSize: { c: 0.9, e: 0.9, f: 0.4, h: 0.9 } })
    s.plants.h!.alive = false
    const before = structuredClone({ plants: s.plants, organic: s.cells.organic, events: s.events })
    expect(Object.values(s.plants).filter(canPrune)).toEqual([])
    applyEcoAction(s, d, { type: 'prune', ids: ['c', 'e', 'f', 'h', 'nadie'] })
    expect(s.plants).toEqual(before.plants)
    expect(s.cells.organic).toEqual(before.organic)
    expect(s.events).toEqual(before.events)
  })

  it('si basta para que dejen de estorbarse, el diagnóstico se retira al momento', () => {
    const d = design([plant('a', 'broadleaf', -0.12, 0), plant('b', 'broadleaf', 0.12, 0)])
    const s = createEcoState(d, { plantSize: 0.95 })
    advanceEcosystem(s, d, DAY)
    const found = s.diagnoses.find((x) => x.kind === 'crowding')!
    expect(found.plants.sort()).toEqual(['a', 'b'])
    applyEcoAction(s, d, { type: 'prune', ids: found.plants })
    applyEcoAction(s, d, { type: 'prune', ids: found.plants })
    expect(s.diagnoses.map((x) => x.kind)).not.toContain('crowding')
  })
})

describe('competencia y equilibrio', () => {
  const crowded = () => {
    const d = design([plant('a', 'broadleaf', -0.05, 0), plant('b', 'broadleaf', 0.05, 0), plant('c', 'broadleaf', 0, 0.08)])
    const s = createEcoState(d, { plantSize: 0.95 })
    advanceEcosystem(s, d, DAY)
    return { d, s, crowding: () => s.diagnoses.find((x) => x.kind === 'crowding')! }
  }

  it('estorbarse estando sanas es leve, aunque la especie llegue a su tope de tensión', () => {
    const { s, crowding } = crowded()
    expect(s.plants.a!.stress).toBeGreaterThanOrEqual(0.55)
    expect(crowding().severity).toBe('notice')
    expect(balanceBreaker(s)).toBeNull()
  })

  it.each([[0.5, 'warning'], [0.25, 'critical']] as const)('con la salud en %s por falta de espacio es %s', (health, severity) => {
    const { d, s, crowding } = crowded()
    for (const p of Object.values(s.plants)) p.health = health
    applyEcoAction(s, d, { type: 'water', liters: 0.001 })
    expect(crowding().severity).toBe(severity)
    expect(balanceBreaker(s)).toBe('crowding')
  })

  it('regar, abonar y podar mantiene la demostración tropical más de 90 días en equilibrio', () => {
    const d = createDemoDesign()
    const { plantSize, fauna } = BIOMES.tropical.demo
    const s = createEcoState(d, { startMinutes: 540, plantSize, fauna })
    for (let day = 1; day <= 210; day++) {
      advanceEcosystem(s, d, DAY)
      if (day % 20 === 0) applyEcoAction(s, d, { type: 'water', liters: 0.1 })
      if (day % 60 === 0) applyEcoAction(s, d, { type: 'fertilize', units: fertilizerUnits(d, 0.25) })
      const crowding = s.diagnoses.find((x) => x.kind === 'crowding')
      if (day % 30 === 0 && crowding) applyEcoAction(s, d, { type: 'prune', ids: crowding.plants })
    }
    expect(s.events.some((e) => e.kind === 'pruning')).toBe(true)
    expect(s.balance.best / 24).toBeGreaterThan(90)
  })
})

/**
 * Valores tomados del motor de la 1.4.0, antes de que existiera la poda: sin podar, un terrario guardado debe crecer
 * igual que entonces. Cada cifra es la suma de un campo ponderada por la posición, para que un intercambio también se note.
 */
const BEFORE: Record<BiomeId, Record<'size' | 'health' | 'spread' | 'soilWater' | 'nutrients' | 'organic' | 'fungi' | 'temperature' | 'springtails', number>> = {
  tropical: {
    size: 172.55826274757752, health: 175.81106436529112, spread: 22.739294183654973, soilWater: 75.55874486284141, nutrients: 1966.037457876475,
    organic: 294.188944996314, fungi: 205.54695227209646, temperature: 552609.7856130057, springtails: 13056.974309507623,
  },
  temperate: {
    size: 195.60745186782017, health: 205.691364666545, spread: 25.10714172344419, soilWater: 115.5386551714387, nutrients: 3127.183222206124,
    organic: 438.11166118101124, fungi: 640.8732573162372, temperature: 244315.09048152252, springtails: 33667.20835999153,
  },
  desert: {
    size: 66.31194621262534, health: 19.75238297026295, spread: 0, soilWater: 1.5705978989476326, nutrients: 1720.0393141672475,
    organic: 470.1208191375004, fungi: 0.04199394065655297, temperature: 432754.2780507149, springtails: 0,
  },
}
const weighted = (values: readonly number[]) => total(values.map((v, i) => v * (i + 1)))
const measure = (s: EcoState, key: keyof (typeof BEFORE)['tropical']) =>
  weighted(key === 'size' || key === 'health' || key === 'spread' ? Object.values(s.plants).map((p) => p[key]) : s.cells[key])

it.each(BIOME_IDS)('sin podar, 60 días de la demostración (%s) acaban igual que antes de que existiera la poda', (biome) => {
  const d: DioramaDesign = createDemoDesign(biome)
  const { plantSize, fauna } = BIOMES[biome].demo
  const s = createEcoState(d, { startMinutes: 540, plantSize, fauna })
  advanceEcosystem(s, d, 60 * DAY)
  for (const [key, value] of Object.entries(BEFORE[biome])) {
    const now = measure(s, key as keyof (typeof BEFORE)['tropical'])
    // Margen relativo: otro motor de JavaScript puede cambiar los últimos bits.
    expect(Math.abs(now - value), key).toBeLessThanOrEqual(1e-6 * Math.max(1, value))
  }
})
