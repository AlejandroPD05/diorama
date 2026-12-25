import type { Color } from 'three'
import { describe, expect, it } from 'vitest'
import { createDemoDesign } from '@/domain/demo'
import { createSkySample, sampleSky } from '@/graphics/lighting/sky'
import { isBarren, recipes } from '@/graphics/terrain/debris'

const luminance = ({ r, g, b }: Color) => 0.2126 * r + 0.7152 * g + 0.0722 * b

/** Luz que llega a lo que mira hacia la ventana: cielo, sol o luna, y la propia ventana. */
function light(elevation: number, phase: number, dark: number): number {
  const s = sampleSky(createSkySample(), elevation, phase, 0.9, dark)
  return s.hemi * luminance(s.ambient) + s.intensity * luminance(s.color) + luminance(s.window)
}

/** De noche cerrada a la mañana, o de la tarde a la noche leída al revés. */
const elevations = Array.from({ length: 81 }, (_, i) => -0.5 + i / 100)

describe('el paso entre la noche y el día', () => {
  it.each([['amanecer', -1, 0], ['amanecer', -1, 1], ['anochecer', 1, 0], ['anochecer', 1, 1]] as const)('al %s la luz no se hunde (fase %i, tema oscuro %i)', (_, phase, dark) => {
    let brightest = 0
    for (const e of elevations) {
      const now = light(e, phase, dark)
      // La luna se va mientras llega el sol: en el relevo se admite una bajada que no se aprecia.
      expect(now, `altura solar ${e.toFixed(2)}`).toBeGreaterThan(brightest * 0.93)
      brightest = Math.max(brightest, now)
    }
  })

  it('el fondo solo se aclara', () => {
    const ambient = elevations.map((e) => luminance(sampleSky(createSkySample(), e, -1, 0.9, 1).ambient))
    for (let i = 1; i < ambient.length; i++) expect(ambient[i]).toBeGreaterThanOrEqual(ambient[i - 1]!)
  })
})

describe('menudencias del suelo', () => {
  const counts = (barren: boolean) => Object.fromEntries(Object.entries(recipes(barren)).map(([kind, r]) => [kind, r.count]))

  it('el bosque conserva su hojarasca y el desierto no tiene hojas', () => {
    expect(counts(isBarren(createDemoDesign('tropical')))).toEqual({ crumbs: 680, pebbles: 100, leaves: 78, twigs: 54 })
    expect(counts(isBarren(createDemoDesign('temperate')))).toEqual({ crumbs: 680, pebbles: 100, leaves: 78, twigs: 54 })
    expect(counts(isBarren(createDemoDesign('desert')))).toEqual({ crumbs: 680, pebbles: 150, leaves: 0, twigs: 10 })
  })

  it('basta con arena arriba, y un proyecto antiguo sin bioma sigue siendo un bosque', () => {
    const old = { ...createDemoDesign('tropical'), biome: undefined }
    expect(isBarren(old)).toBe(false)
    expect(isBarren({ ...old, substrate: [...old.substrate, { material: 'sand', thickness: 0.1 }] })).toBe(true)
  })
})
