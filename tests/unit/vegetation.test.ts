import { describe, expect, it } from 'vitest'
import { SPECIES } from '@/domain/species'
import type { PlantSpeciesId } from '@/domain/types'
import { createEcoState, dailyMeanLight, plantConditions } from '@/ecology'
import { commonBand, describeNeed, needsOf, optimumBand } from '@/ui/vegetation'
import { design, plant } from './ecology/helpers'

const good = { light: 0.5, soil: 0.6, air: 0.8, temperature: 22 }
const need = (id: PlantSpeciesId, key: keyof typeof good, value: number) => needsOf(id, { ...good, [key]: value }).find((n) => n.key === key)!
const text = (v: string) => v.replaceAll('\u00a0', ' ')

describe('lo que necesita una planta', () => {
  it('los bordes de la franja aún están bien, y pasarlos ya no', () => {
    const [min, low, high, max] = SPECIES.fern.soilMoisture
    expect([low, high].map((v) => need('fern', 'soil', v).state)).toEqual(['ok', 'ok'])
    expect(need('fern', 'soil', low - 0.001)).toMatchObject({ state: 'low', severe: false })
    expect(need('fern', 'soil', high + 0.001)).toMatchObject({ state: 'high', severe: false })
    expect(need('fern', 'soil', min)).toMatchObject({ state: 'low', severe: true })
    expect(need('fern', 'soil', max)).toMatchObject({ state: 'high', severe: true })
  })
  it('el aire saturado solo es un exceso para quien no lo soporta', () => {
    expect(need('fern', 'air', 1)).toMatchObject({ state: 'ok', band: [0.6, null] })
    expect(need('cactus', 'air', 1)).toMatchObject({ state: 'high', severe: true, band: [0.1, 0.65] })
    expect(need('fern', 'air', 0.35)).toMatchObject({ state: 'low', severe: true })
  })
  it('se dice con palabras y con las cifras que lo explican', () => {
    const say = (...a: Parameters<typeof need>) => {
      const { name, verdict, figures } = describeNeed(need(...a))
      return text(`${name}: ${verdict}. ${figures}`)
    }
    expect(say('fern', 'soil', 0.33)).toBe('suelo: algo seco. 33 %, pide 40–85 %')
    expect(say('fern', 'air', 0.8)).toBe('aire: bien. 80 %, pide 60 % o más')
    expect(say('cactus', 'light', 0.2)).toBe('luz: muy escasa. 0,20, pide 0,62–1,70')
    expect(say('ivy', 'temperature', 31)).toBe('temperatura: demasiado alta. 31,0 °C, pide 6–22 °C')
  })
  it('lee lo que recibe cada planta en su sitio', () => {
    const d = design([plant('a', 'fern', -0.5, 0)])
    const s = createEcoState(d)
    const here = plantConditions(s, d, 'a')!
    expect(here.light).toBeCloseTo(s.plants.a!.lightAverage, 12)
    expect(here.light).toBeLessThanOrEqual(dailyMeanLight(d.environment) + 1e-9)
    expect(here.soil).toBeGreaterThan(0)
    expect(plantConditions(s, d, 'otra')).toBeNull()
  })
})

describe('franja común', () => {
  const plants = (...ids: PlantSpeciesId[]) => Object.values(createEcoState(design(ids.map((id, i) => plant(id, id, i * 0.5 - 0.5, 0)))).plants)
  it('es lo que comparten todas las vivas', () => {
    expect(commonBand(plants('fern', 'fittonia'), 'soilMoisture')).toEqual([0.45, 0.8])
    expect(optimumBand(plants('fern', 'fittonia'), 'soilMoisture')).toEqual([0.45, 0.8])
  })
  it('sin nada en común no se inventa: solo la reglilla usa una media', () => {
    expect(commonBand(plants('fittonia', 'cactus'), 'soilMoisture')).toBeNull()
    expect(optimumBand(plants('fittonia', 'cactus'), 'soilMoisture')).toEqual([(0.45 + 0.1) / 2, (0.8 + 0.42) / 2])
    expect(commonBand(plants('fern').map((p) => ({ ...p, alive: false })), 'soilMoisture')).toBeNull()
  })
})
