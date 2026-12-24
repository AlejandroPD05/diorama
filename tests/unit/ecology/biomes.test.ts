import { describe, expect, it } from 'vitest'
import { BIOME_IDS, BIOMES } from '@/domain/biomes'
import { createDemoDesign } from '@/domain/demo'
import { advanceEcosystem, applyEcoAction, createEcoState, summarize } from '@/ecology'

describe('biomas', () => {
  it.each(BIOME_IDS)('la demostración «%s» sigue sana a los treinta días', (id) => {
    const design = createDemoDesign(id)
    const { plantSize, fauna } = BIOMES[id].demo
    const state = createEcoState(design, { plantSize, fauna })
    expect(summarize(state, design).soilMoisture).toBeCloseTo(BIOMES[id].saturation, 1)
    advanceEcosystem(state, design, 15 * 1440)
    // El desierto se riega de tarde en tarde; los cerrados reciclan su agua.
    if (id === 'desert') applyEcoAction(state, design, { type: 'water', liters: 0.25 })
    advanceEcosystem(state, design, 15 * 1440)
    for (const p of Object.values(state.plants)) {
      expect(p.alive).toBe(true)
      expect(p.health).toBeGreaterThan(0.75)
    }
  }, 30_000)
})
