import { describe, expect, it } from 'vitest'
import { BIOMES } from '@/domain/biomes'
import { CATALOG, traitsOf } from '@/domain/catalog'
import type { DioramaDesign, PlantSpeciesId } from '@/domain/types'
import { advanceEcosystem, createEcoState } from '@/ecology'
import { DAY, design, plant } from './helpers'

const simulate = (d: DioramaDesign, days: number) => {
  const s = createEcoState(d)
  advanceEcosystem(s, d, days * DAY)
  return s
}
const desert = { substrate: BIOMES.desert.substrate.map((l) => ({ ...l })) }
const one = (id: PlantSpeciesId, days: number, environment: Parameters<typeof design>[1], options: Parameters<typeof design>[2] = {}) =>
  simulate(design([plant('p', id, 0, 0)], environment, options), days).plants.p

describe('especies de otros climas', () => {
  it('las suculentas aguantan la sequía que mata a un helecho', () => {
    const { environment } = BIOMES.desert
    const fern = one('fern', 25, environment, desert)
    expect(fern.alive).toBe(false)
    for (const id of BIOMES.desert.species) {
      const p = one(id, 25, environment, desert)
      expect(p.alive, id).toBe(true)
      expect(p.health, id).toBeGreaterThan(0.75)
    }
  })

  it('en un terrario tropical cerrado, a las suculentas les sobra humedad en el aire', () => {
    const s = simulate(design([plant('p', 'echeveria', 0, 0), plant('f', 'fern', 0.8, 0.2)], BIOMES.tropical.environment), 20)
    expect(s.diagnoses.map((d) => d.kind)).toContain('humid-air')
    expect(s.plants.p.alive).toBe(true)
    expect(s.plants.p.health).toBeLessThan(s.plants.f.health - 0.4)
    expect(s.diagnoses.find((d) => d.kind === 'humid-air')?.plants).toEqual(['p'])
  })

  it('con frío, las especies templadas siguen sanas y las tropicales se resienten', () => {
    const cold = { ...BIOMES.temperate.environment, roomTemperature: 10 }
    for (const id of BIOMES.temperate.species) expect(one(id, 20, cold).health, id).toBeGreaterThan(0.8)
    expect(one('fittonia', 20, cold).health).toBeLessThan(0.5)
  })

  it('cada bioma recomienda especies del catálogo, y sus rasgos salen de los parámetros', () => {
    const known = new Set(CATALOG.map((i) => i.id))
    for (const b of Object.values(BIOMES)) for (const id of b.species) expect(known.has(id)).toBe(true)
    for (const id of BIOMES.desert.species) expect(traitsOf(id)).toEqual(expect.arrayContaining(['bright', 'drought', 'dry-air']))
    for (const id of ['ivy', 'oxalis', 'hartstongue', 'sedge'] as const) expect(traitsOf(id)).toContain('cool')
  })
})
