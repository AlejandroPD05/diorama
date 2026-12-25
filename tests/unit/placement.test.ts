import { describe, expect, it } from 'vitest'
import { CATALOG, matches, traitsOf } from '@/domain/catalog'
import { isInside } from '@/domain/containers'
import { createDemoDesign, DEMO_PLANT_SIZE } from '@/domain/demo'
import { changeContainer, digPond, findFreeSpot, MAX_PONDS, maxRelief, minRelief, placementProblem } from '@/domain/placement'
import { SPECIES } from '@/domain/species'
import { createTerrain, sculptTerrain, substrateThickness, surfaceHeight } from '@/domain/terrain'
import type { ContainerKind, DioramaElement, PlantSpeciesId, WaterElement } from '@/domain/types'
import { design, plant, pond, rock } from './ecology/helpers'

const growth = { size: DEMO_PLANT_SIZE, spread: 0 }
const KINDS: ContainerKind[] = ['dome', 'sphere', 'cylinder', 'box']

describe('colocación', () => {
  it('la demostración cumple sus propias reglas', () => {
    const d = createDemoDesign()
    const problems = d.elements.flatMap((e) => {
      const p = placementProblem(d, e, growth)
      return p ? [`${e.id} ${e.variant}: ${p.reason} ${p.reason === 'overlap' ? p.with.id : ''}`] : []
    })
    expect(problems).toEqual([])
  })

  it('rechaza lo que queda fuera del cristal, contando el volumen del objeto', () => {
    const d = design()
    expect(placementProblem(d, rock('r', 0, 0))).toBeNull()
    expect(placementProblem(d, rock('r', 1.4, 0))).toEqual({ reason: 'outside' })
    // El centro de la roca está dentro, pero su cuerpo atravesaría la pared.
    expect(isInside('dome', 1.25, 0.7, 0)).toBe(true)
    expect(placementProblem(d, rock('r', 1.25, 0))).toEqual({ reason: 'outside' })
    expect(placementProblem(d, plant('p', 'fern', 1.25, 0))).toBeNull()
  })

  it('rechaza lo que choca con el techo', () => {
    const d = design([], {}, { container: 'box' })
    expect(placementProblem(d, plant('p', 'climber', 0, 0, 1), { size: 0.4, spread: 0 })).toBeNull()
    expect(placementProblem(d, plant('p', 'climber', 0, 0, 1.6), { size: 1, spread: 0 })).toEqual({ reason: 'too-tall' })
  })

  it('detecta solapes entre macizos y deja convivir copas y tapizantes', () => {
    const boulder = rock('r', 0, 0)
    const d = design([boulder, plant('f', 'fern', 0.6, 0)])
    expect(placementProblem(d, rock('n', 0.3, 0))).toEqual({ reason: 'overlap', with: boulder })
    expect(placementProblem(d, plant('n', 'fittonia', 0.8, 0))).toBeNull()
    for (const carpet of ['moss', 'creeper', 'ivy'] as const) expect(placementProblem(d, plant('n', carpet, 0, 0)), carpet).toBeNull()
    expect(placementProblem(d, boulder)).toBeNull()
  })

  it('un tronco choca según su orientación', () => {
    const trunk = (yaw: number): DioramaElement => ({ ...rock('t', 0, 0), category: 'wood', variant: 'trunk', rotation: [0, yaw, 0] }) as DioramaElement
    const d = design([rock('r', 0.75, 0)])
    expect(placementProblem(d, trunk(0))?.reason).toBe('overlap')
    expect(placementProblem(d, trunk(Math.PI / 2))).toBeNull()
  })

  it('limita el número de charcas', () => {
    const d = design([0, 1, 2, 3].map((i) => pond(`p${i}`, Math.cos(i * 1.57) * 0.9, Math.sin(i * 1.57) * 0.9, 0.2)))
    expect(d.elements).toHaveLength(MAX_PONDS)
    expect(placementProblem(d, pond('n', 0, 0, 0.2))).toEqual({ reason: 'too-many-ponds' })
  })

  it('encuentra el hueco libre más cercano y avisa cuando no queda', () => {
    const d = design([rock('r', 0, 0)])
    const spot = findFreeSpot(d, rock('n', 0, 0))!
    expect(placementProblem(d, spot)).toBeNull()
    expect(Math.hypot(spot.x, spot.z)).toBeLessThan(0.8)
    expect(findFreeSpot(d, rock('n', 0, 0, 6))).toBeNull()
  })

  it('excavar una charca crea hondura sin perforar la base y es estable', () => {
    const d = design()
    const p = pond('p', 0.3, 0.2, 0.4) as WaterElement
    const dug = { ...d, terrain: digPond(d, p) }
    expect(surfaceHeight(dug, 0.3, 0.2)).toBeLessThan(surfaceHeight(dug, 0.75, 0.2) - 0.1)
    expect(Math.min(...dug.terrain.heights)).toBeGreaterThanOrEqual(minRelief(d))
    expect(digPond(dug, p)).toBe(dug.terrain)
  })
})

describe('relieve', () => {
  it('elevar nunca baja lo que ya superaba el límite, ni hundir lo sube', () => {
    const t = createTerrain('dome', 3, 1)
    const low = Math.min(...t.heights)
    const high = Math.max(...t.heights)
    const up = sculptTerrain(t, 0, 0, 1, 0.1, low, high - 0.2)
    const down = sculptTerrain(t, 0, 0, 1, -0.1, low + 0.2, high)
    expect(up.heights.every((h, i) => h >= t.heights[i]!)).toBe(true)
    expect(down.heights.every((h, i) => h <= t.heights[i]!)).toBe(true)
  })
  it.each(KINDS)('en «%s» queda margen para elevar el terreno de la demostración', (kind) => {
    const next = changeContainer(createDemoDesign(), kind, () => growth).design
    expect(maxRelief(next)).toBeGreaterThan(Math.max(...next.terrain.heights) + 0.05)
  })
})

describe('cambio de recipiente', () => {
  it.each(KINDS)('la demostración cabe en «%s» respetando las reglas', (kind) => {
    const d = createDemoDesign()
    const { design: next, dropped } = changeContainer(d, kind, () => growth)
    expect(next.container).toBe(kind)
    expect(next.elements.length + dropped.length).toBe(d.elements.length)
    expect(dropped.length).toBeLessThanOrEqual(2)
    expect(next.elements.map((e) => placementProblem(next, e, growth)).filter(Boolean)).toEqual([])
    // Mismo orden e identidad: el estado ecológico de cada planta se conserva.
    expect(next.elements.map((e) => e.id)).toEqual(d.elements.filter((e) => !dropped.includes(e)).map((e) => e.id))
  })

  it('reduce las capas si no caben', () => {
    const d = design([], {}, { substrate: [{ material: 'soil', thickness: 1.2 }] })
    const next = changeContainer(d, 'box', () => null).design
    expect(substrateThickness(next.substrate)).toBeLessThan(0.9)
  })
})

describe('catálogo', () => {
  it('cubre todas las especies y busca sin tildes', () => {
    expect(CATALOG.map((i) => i.id)).toEqual(expect.arrayContaining(Object.keys(SPECIES)))
    expect(matches('raices', 'Raíces')).toBe(true)
    expect(matches('helecho sombra', 'Helecho', 'Sombra luminosa')).toBe(true)
    expect(matches('cactus', 'Helecho')).toBe(false)
  })
  it('los rasgos distinguen especies', () => {
    const all = (Object.keys(SPECIES) as PlantSpeciesId[]).map((s) => traitsOf(s).join())
    expect(new Set(all).size).toBeGreaterThan(3)
  })
})
