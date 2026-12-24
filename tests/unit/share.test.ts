import { describe, expect, it } from 'vitest'
import { BIOME_IDS, BIOMES } from '@/domain/biomes'
import { createDemoDesign } from '@/domain/demo'
import { advanceEcosystem, createEcoState } from '@/ecology'
import { packTerrarium, SHARE_KEY, shareable, type SharedTerrarium, unpackTerrarium } from '@/persistence/share'

const demo = (biome: (typeof BIOME_IDS)[number]): SharedTerrarium => {
  const design = createDemoDesign(biome)
  const { plantSize, fauna } = BIOMES[biome].demo
  const eco = createEcoState(design, { plantSize, fauna })
  advanceEcosystem(eco, design, 2 * 1440)
  return shareable(`Ñandú «${biome}» 🌿`, 'experiment', design, plantSize, eco)
}

describe('compartir con un enlace', () => {
  it.each(BIOME_IDS)('el terrario %s llega idéntico y cabe en un mensaje', async (biome) => {
    const shared = demo(biome)
    const link = await packTerrarium(shared)
    expect(link).toMatch(/^#terrario=[\w-]+$/)
    expect(link.length).toBeLessThan(12_000)
    const received = await unpackTerrarium(link)
    expect(received).toEqual(shared)
    // El mismo diseño da el mismo futuro en los dos navegadores.
    const futures = [shared, received].map(({ design, sizes, fauna }) => {
      const eco = createEcoState(design, { plantSize: sizes, fauna })
      advanceEcosystem(eco, design, 2 * 1440)
      return JSON.stringify(eco)
    })
    expect(futures[0]).toBe(futures[1])
  })

  it('las lecturas de una calibración no viajan, pero el ajuste sí', async () => {
    const design = createDemoDesign()
    const error = { temperature: 1, humidity: null, soil: null }
    const fit = { factors: { warming: 2, evaporation: 1, leakage: 1, roomOffset: 0 }, before: error, after: error, readings: 9 }
    const calibrated = { ...design, calibration: { readings: [{ minutes: 1, temperature: 20, humidity: null, soil: null, water: null }], fit } }
    const { design: received } = await unpackTerrarium(await packTerrarium(shareable('a', 'ecosystem', calibrated, 0.5, createEcoState(calibrated))))
    expect(received.calibration).toEqual({ readings: [], fit })
  })

  it('un enlace cortado, manipulado o ajeno se rechaza', async () => {
    const link = await packTerrarium(demo('desert'))
    const pack = (value: unknown) => packTerrarium(value as SharedTerrarium)
    const { design } = demo('desert')
    for (const bad of [link.slice(0, -40), `${SHARE_KEY}hola`, SHARE_KEY, '#otra-cosa', link + 'A'.repeat(200_000)]) await expect(unpackTerrarium(bad)).rejects.toThrow()
    await expect(unpackTerrarium(await pack({ ...demo('desert'), design: { ...design, container: 'pecera' } }))).rejects.toThrow()
    await expect(unpackTerrarium(await pack({ ...demo('desert'), design: { ...design, seed: null } }))).rejects.toThrow()
  })

  it('no se descomprime sin límite', async () => {
    const huge = { ...demo('desert'), name: 'a'.repeat(5_000_000) }
    await expect(unpackTerrarium(await packTerrarium(huge))).rejects.toThrow('demasiado grande')
  })
})
