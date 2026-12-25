import { beforeEach, describe, expect, it } from 'vitest'
import { createDemoDesign, DEMO_PLANT_SIZE } from '@/domain/demo'
import { advanceEcosystem, createEcoState, summarize } from '@/ecology'
import { useEditor } from '@/state/editor'
import { getEco, useStudio } from '@/state/studio'
import { DAY, violations, waterError } from './ecology/helpers'

const studio = () => useStudio.getState()
const editor = () => useEditor.getState()
const summary = () => summarize(getEco(), studio().design)
const live = (days: number) => advanceEcosystem(getEco(), studio().design, days * DAY)

/** Depósitos del ecosistema: lo que deshacer debe devolver. */
const stores = () => {
  const s = getEco()
  return [...s.cells.soilWater, ...s.cells.nutrients, ...s.cells.organic, ...s.cells.fungi, ...s.cells.temperature, ...Object.values(s.ponds),
    s.drainageWater, s.glassWater, s.air.vapor, s.ledger.input - s.ledger.lost]
}
/** Las plantas sin el estrés, que se recalcula en cada paso a partir de lo demás. */
const growth = () => Object.fromEntries(Object.entries(getEco().plants).map(([id, p]) => [id, { ...p, stress: 0, limiting: null }]))
const largestGap = (a: number[], b: number[]) => (a.length === b.length ? a.reduce((max, v, i) => Math.max(max, Math.abs(v - b[i]!)), 0) : Infinity)

describe('deshacer y el ecosistema', () => {
  beforeEach(() => {
    const design = createDemoDesign()
    studio().load({ name: 'Prueba', design, eco: createEcoState(design, { startMinutes: 540, plantSize: DEMO_PLANT_SIZE }), mode: 'ecosystem', viewHour: 12, clock: { speed: 1, paused: true, queuedMinutes: 0 } })
    editor().reset()
    live(12)
  })

  const pondId = () => studio().design.elements.find((e) => e.category === 'water')!.id
  const EDITS: [string, () => void][] = [
    ['cambiar de recipiente', () => editor().setContainer('box')],
    ['quitar una capa', () => editor().setSubstrate(studio().design.substrate.slice(0, -1))],
    ['engrosar una capa', () => editor().setSubstrate(studio().design.substrate.map((l) => ({ ...l, thickness: l.thickness * 1.2 })))],
    ['eliminar una charca', () => { editor().select(pondId()); editor().remove() }],
    ['eliminar una planta', () => { editor().select('demo-4'); editor().remove() }],
  ]

  it.each(EDITS)('%s y deshacer deja los depósitos como estaban; rehacer, como quedaron', (name, edit) => {
    const before = stores()
    const plants = growth()
    edit()
    const after = stores()
    if (name !== 'eliminar una planta') expect(largestGap(after, before)).toBeGreaterThan(1e-4)
    for (let i = 0; i < 3; i++) {
      studio().undo()
      expect(largestGap(stores(), before)).toBeLessThan(1e-9)
      expect(growth()).toEqual(plants)
      studio().redo()
      expect(largestGap(stores(), after)).toBeLessThan(1e-9)
    }
    expect(waterError(getEco())).toBeLessThan(1e-6)
  })

  it('varios cambios seguidos se deshacen sin fabricar agua ni nutrientes', () => {
    const before = summary()
    for (let i = 0; i < 3; i++) {
      editor().setContainer('box')
      editor().setContainer('sphere')
      studio().undo()
      studio().undo()
    }
    const now = summary()
    for (const key of ['soilMoisture', 'nutrients', 'organic', 'totalWater'] as const) expect(now[key]).toBeCloseTo(before[key], 9)
  })

  it.each(EDITS)('%s, dejar pasar días y deshacer conserva el balance y no rebobina', (_, edit) => {
    const before = summary()
    edit()
    live(5)
    const minutes = getEco().minutes
    studio().undo()
    expect(getEco().minutes).toBe(minutes)
    expect(waterError(getEco())).toBeLessThan(1e-6)
    expect(violations(getEco())).toEqual([])
    expect(summary().nutrients).toBeLessThan(before.nutrients * 1.1)
    expect(summary().totalWater).toBeLessThan(before.totalWater * 1.05)
    live(2)
    expect(violations(getEco())).toEqual([])
  })

  it('deshacer una poda devuelve tamaño, extensión y materia orgánica, retira el suceso y no rompe la racha', () => {
    getEco().balance.hours = 300
    const { creeper, fern } = Object.fromEntries(Object.values(getEco().plants).map((p) => [p.species, p.id]))
    const before = stores()
    const plants = growth()
    const noted = () => getEco().events.filter((e) => e.kind === 'pruning').map((e) => e.elementId)
    expect(getEco().plants[creeper!]!.spread).toBeGreaterThan(0)
    editor().prune([creeper!, fern!])
    expect(editor().notice).toMatchObject({ tone: 'info', text: '2 plantas podadas. Lo cortado abona el suelo.' })
    const after = stores()
    const pruned = growth()
    const events = getEco().events
    expect(noted().sort()).toEqual([creeper, fern].sort())
    for (let i = 0; i < 3; i++) {
      studio().undo()
      expect(growth()).toEqual(plants)
      expect(largestGap(stores(), before)).toBeLessThan(1e-9)
      expect(noted()).toEqual([])
      studio().redo()
      expect(growth()).toEqual(pruned)
      expect(largestGap(stores(), after)).toBeLessThan(1e-9)
      expect(getEco().events).toEqual(events)
    }
    expect(getEco().balance.hours).toBe(300)
  })

  it('deshacer una poda días después conserva la salud de ahora y el orden del registro', () => {
    const { fern } = Object.fromEntries(Object.values(getEco().plants).map((p) => [p.species, p.id]))
    const { size } = getEco().plants[fern!]!
    editor().prune([fern!])
    live(5)
    studio().act({ type: 'water', liters: 0.05 })
    const { health, ageDays } = getEco().plants[fern!]!
    studio().undo()
    expect(getEco().plants[fern!]).toMatchObject({ size, health, ageDays })
    studio().redo()
    const ids = getEco().events.map((e) => e.id)
    expect(ids).toEqual(ids.toSorted((a, b) => a - b))
    expect(violations(getEco())).toEqual([])
  })

  it('deshacer una poda cuando la planta ya ha muerto no toca lo suyo, y rehacerla tampoco', () => {
    const { fern, creeper } = Object.fromEntries(Object.values(getEco().plants).map((p) => [p.species, p.id]))
    const creeperSize = getEco().plants[creeper!]!.size
    editor().prune([fern!])
    const organic = () => getEco().cells.organic.reduce((a, b) => a + b, 0)
    const noted = () => getEco().events.filter((e) => e.kind === 'pruning').map((e) => e.elementId)
    const [before, { size }] = [organic(), getEco().plants[fern!]!]
    Object.assign(getEco().plants[fern!]!, { alive: false, health: 0 })
    for (const step of [() => studio().undo(), () => studio().redo()]) {
      step()
      expect(getEco().plants[fern!]!.size).toBe(size)
      expect(organic()).toBeCloseTo(before, 9)
      expect(noted()).toEqual([fern])
    }
    expect(getEco().plants[creeper!]!.size).toBe(creeperSize)
  })

  it('regar entre la edición y deshacer no se pierde', () => {
    editor().select('demo-4')
    editor().remove()
    const dry = summary().totalWater
    studio().act({ type: 'water', liters: 0.1 })
    studio().undo()
    expect(summary().totalWater).toBeCloseTo(dry + 0.1, 6)
  })
})
