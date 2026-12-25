import { describe, expect, it } from 'vitest'
import type { EcoEvent, EcoEventKind, EcoState } from '@/ecology/types'
import { describeEvent, EVENT_FILTERS, matches } from '@/ui/history/events'
import { nearest, niceScale, seriesOf, timeTicks, windowOf } from '@/ui/history/series'

const source = (count: number, minutes = (count - 1) * 60): Pick<EcoState, 'minutes' | 'history'> => {
  const values = Array.from({ length: count }, (_, i) => i % 24)
  return { minutes, history: { temperature: values, humidity: values, soil: values, light: values, nutrients: values, health: values.map(() => null), springtails: values, isopods: values } }
}
const point = (low: number, high = low) => ({ minutes: 0, value: (low + high) / 2, low, high })

describe('series del historial', () => {
  it('sin muestras no hay ventana', () => expect(windowOf(source(0, 30), 'day')).toBeNull())

  it('24 horas y 7 días muestran cada hora; 30 días resume tramos completos de 24 h', () => {
    const s = source(721)
    expect(seriesOf(s, 'soil', windowOf(s, 'day')!)).toHaveLength(25)
    expect(seriesOf(s, 'soil', windowOf(s, 'week')!)).toHaveLength(169)
    const month = seriesOf(s, 'soil', windowOf(s, 'month')!)
    expect(month).toHaveLength(30)
    // Todos los tramos abarcan un día entero: misma media, sin caídas falsas en los extremos.
    for (const p of month) expect(p).toMatchObject({ value: 11.5, low: 0, high: 23 })
    expect(month.at(-1)!.minutes).toBe(s.minutes - 720)
  })

  it('con pocos datos el periodo largo sigue siendo horario y empieza en la primera muestra', () => {
    const s = source(49, 48 * 60 + 25)
    const w = windowOf(s, 'month')!
    expect(w).toMatchObject({ first: 0, start: 0, end: 48 * 60, daily: false })
    expect(seriesOf(s, 'soil', w)).toHaveLength(49)
  })

  it('la escala tiene divisiones redondas, contiene los datos y no exagera variaciones mínimas', () => {
    const flat = niceScale([point(0.61, 0.612)], 0.3, 0, 1)
    expect(flat.max - flat.min).toBeGreaterThanOrEqual(0.3)
    const full = niceScale([point(0.98, 1)], 0.3, 0, 1)
    expect(full.max).toBe(1)
    const zero = niceScale([point(0, 0.02)], 0.3, 0)
    expect(zero.min).toBe(0)
    for (const [low, high] of [[18.7, 27.4], [0.004, 2.7], [0, 0]] as const) {
      const s = niceScale([point(low, high)], 0.3, 0)
      expect(s.min).toBeLessThanOrEqual(low)
      expect(s.max).toBeGreaterThanOrEqual(high)
      expect(s.ticks.length).toBeGreaterThanOrEqual(2)
      expect(s.ticks.length).toBeLessThanOrEqual(6)
    }
  })

  it('las marcas del tiempo caen dentro y no se amontonan', () => {
    for (const range of ['day', 'week', 'month'] as const) for (const count of [3, 13, 30, 49, 60, 170, 721]) {
      const w = windowOf(source(count), range)!
      const ticks = timeTicks(w)
      expect(ticks.length).toBeLessThanOrEqual(6)
      for (const t of ticks) expect(t.minutes >= w.start && t.minutes <= w.end).toBe(true)
    }
  })

  it('busca la muestra más cercana', () => {
    const s = source(25)
    expect(nearest(seriesOf(s, 'soil', windowOf(s, 'day')!), 130)).toBe(2)
  })
})

describe('sucesos en palabras', () => {
  const data: Record<EcoEventKind, EcoEvent['data']> = {
    watering: { liters: 0.1, soilMoisture: 0.6 }, fungi: { soilMoisture: 0.6, organic: 1, count: 2 },
    'new-leaf': { species: 'fern', leaves: 12, size: 0.5 }, deterioration: { species: 'moss', health: 0.55, stress: 0.6, factor: 'drought' },
    death: { species: 'fern', ageDays: 12.2, size: 0.4, factor: 'heat' }, decomposition: { species: 'fern', stage: 'half', daysDead: 7, size: 0.2 },
    condensation: { glassTemperature: 18, dewPoint: 19, grams: 1 }, environment: { metric: 'soil', level: 'low', value: 0.28, threshold: 0.3 },
    adjustment: { metric: 'soil', value: 0.4 }, balance: { stage: 'lost', days: 9.5, cause: 'drought' },
    fauna: { fauna: 'isopods', stage: 'extinct', count: 0, cause: 'dry-soil' }, pruning: { species: 'fern', before: 0.8, after: 0.52 },
  }
  it('cada tipo se describe sin huecos y pertenece a un único filtro', () => {
    for (const kind of Object.keys(data) as EcoEventKind[]) {
      const event: EcoEvent = { id: 1, minutes: 0, kind, data: data[kind] }
      const { title, detail } = describeEvent(event, [])
      expect(`${title} ${detail}`).not.toMatch(/undefined|NaN|null/)
      expect(EVENT_FILTERS.filter((f) => matches(event, f.id))).toHaveLength(1)
      expect(matches(event, null)).toBe(true)
    }
  })
  it('la causa del deterioro se explica, y un suceso antiguo sin especie no falla', () => {
    expect(describeEvent({ id: 1, minutes: 0, kind: 'deterioration', data: data.deterioration }, []).detail).toContain('le falta agua')
    expect(describeEvent({ id: 1, minutes: 0, kind: 'death', data: { ageDays: 3, factor: 'none' }, elementId: 'x' }, []).title).toBe('Una planta: muere')
  })
})
