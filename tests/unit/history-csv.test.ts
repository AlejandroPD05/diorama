import { describe, expect, it } from 'vitest'
import { createDemoDesign, DEMO_PLANT_SIZE } from '@/domain/demo'
import { advanceEcosystem, applyEcoAction, createEcoState } from '@/ecology'
import { historyCsv } from '@/ui/history/csv'
import { METRICS } from '@/ui/history/metrics'
import { seriesOf, windowOf } from '@/ui/history/series'

const design = createDemoDesign()
const eco = createEcoState(design, { startMinutes: 540, plantSize: DEMO_PLANT_SIZE })
advanceEcosystem(eco, design, 12 * 1440)
applyEcoAction(eco, design, { type: 'water', liters: 0.1 })
advanceEcosystem(eco, design, 6 * 60)

const table = (range: 'day' | 'month') => {
  const w = windowOf(eco, range)!
  const [header, ...rows] = historyCsv(eco, w, Object.values(eco.plants)).replace('\uFEFF', '').split('\r\n').map((l) => l.split(';'))
  return { w, header: header!, rows }
}

describe('historial en CSV', () => {
  it.each(['day', 'month'] as const)('las cifras de «%s» son las de las gráficas', (range) => {
    const { w, header, rows } = table(range)
    for (const [title, key, by] of [['temperatura (°C)', 'temperature', 1], ['humedad del sustrato (%)', 'soil', 100], ['salud de las plantas (%)', 'health', 100]] as const) {
      const column = header.indexOf(title)
      const points = seriesOf(eco, key, w)
      expect(rows).toHaveLength(points.length)
      rows.forEach((r, i) => expect(Math.abs(Number(r[column]!.replace(',', '.')) - points[i]!.value! * by)).toBeLessThanOrEqual(0.0501))
    }
  })
  it('sitúa cada fila en su día y su hora, y el riego en la suya', () => {
    const { header, rows } = table('day')
    expect(rows.at(-1)!.slice(0, 2)).toEqual(['13', '15:00'])
    const watered = rows.filter((r) => r[header.length - 1]!.includes('Riego de 100'))
    expect(watered).toHaveLength(1)
    expect(['09:00', '10:00']).toContain(watered[0]![1])
  })
  it('sin fauna no hay columnas vacías de fauna', () => {
    expect(table('day').header).toHaveLength(METRICS.length - 2 + 3)
  })
})
