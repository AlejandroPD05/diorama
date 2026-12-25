import { expect, it, vi } from 'vitest'
import { BIOME_IDS, BIOMES } from '@/domain/biomes'
import { createDemoDesign } from '@/domain/demo'
import { advanceEcosystem, createEcoState } from '@/ecology'
import { parseProject, PROJECT_VERSION, serializeProject, type Project } from '@/persistence/project'

// Más de un año simulado por bioma. Va aparte de persistence.test.ts para que corra a la vez que lo demás.
vi.setConfig({ testTimeout: 180_000 })

it.each(BIOME_IDS)('ningún guardado legítimo (%s) se toma por dañado a los 60, 200 y 400 días', (biome) => {
  const design = createDemoDesign(biome)
  const { plantSize, fauna } = BIOMES[biome].demo
  const eco = createEcoState(design, { startMinutes: 540, plantSize, fauna })
  let day = 0
  for (const until of [60, 200, 400]) {
    advanceEcosystem(eco, design, (until - day) * 1440)
    day = until
    const project: Project = {
      format: 'diorama', version: PROJECT_VERSION, id: 'p1', name: 'Largo', createdAt: 1, updatedAt: 2, revision: 0, origin: 'demo', plantSize, mode: 'ecosystem', viewHour: 12,
      clock: { speed: 1, paused: true, queuedMinutes: 0 }, design, eco,
    }
    expect(parseProject(serializeProject(project))).toEqual({ ok: true, ecoReset: false, project })
  }
})
