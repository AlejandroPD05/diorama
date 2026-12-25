/* eslint-disable @typescript-eslint/no-explicit-any -- se estropean archivos a propósito */
import { describe, expect, it, vi } from 'vitest'
import { createDemoDesign, DEMO_PLANT_SIZE } from '@/domain/demo'
import { createEmptyDesign } from '@/domain/starter'
import { advanceEcosystem, applyEcoAction, createEcoState } from '@/ecology'
import { fileName } from '@/persistence/file'
import { migrate, MIGRATIONS, parseProject, PROJECT_VERSION, serializeProject, type Project } from '@/persistence/project'
import { ProjectStore } from '@/persistence/store'
import { MemoryStorage } from './storage'

const DAY = 1440
// Simula semanas: con la máquina ocupada supera los 5 s por defecto.
vi.setConfig({ testTimeout: 60_000 })

function sample(days = 3, id = 'p1'): Project {
  const design = createDemoDesign()
  const eco = createEcoState(design, { startMinutes: 540, plantSize: DEMO_PLANT_SIZE })
  advanceEcosystem(eco, design, days * DAY)
  return {
    format: 'diorama', version: PROJECT_VERSION, id, name: 'Bosque', createdAt: 1, updatedAt: 2, revision: 0, origin: 'demo', plantSize: DEMO_PLANT_SIZE, mode: 'ecosystem', viewHour: 12,
    clock: { speed: 20, paused: true, queuedMinutes: 1440 }, design, eco,
  }
}

const load = (source: string) => {
  const r = parseProject(source)
  if (!r.ok) throw new Error(r.detail)
  return r
}
/** Altera un campo del archivo ya serializado. */
const tamper = (change: (raw: Record<string, never>) => void) => {
  const raw = JSON.parse(serializeProject(sample(1))) as Record<string, never>
  change(raw)
  return JSON.stringify(raw)
}

/** Quita lo que añadió la versión 3. */
const withoutModes = (old: any) => {
  delete old.mode
  delete old.viewHour
  delete old.eco.balance
  delete old.design.environment.heldHumidity
}

describe('formato de proyecto', () => {
  it('la calibración se guarda entera; una lectura o un ajuste imposibles se dejan fuera sin perder el terrario', () => {
    const original = sample(1)
    const error = { temperature: 0.4, humidity: 0.03, soil: null }
    const factors = { warming: 1.6, evaporation: 0.8, leakage: 3, roomOffset: -1 }
    const calibration = { readings: [{ minutes: 29_000_000, temperature: 21, humidity: 0.8, soil: null, water: 0.1 }], fit: { factors, before: error, after: error, readings: 12 } }
    original.design = { ...original.design, calibration }
    const text = serializeProject(original)
    expect(load(text).project.design).toEqual(original.design)
    const spoilt = load(text.replace('"warming":1.6', '"warming":900')).project
    expect(spoilt.design.calibration).toEqual({ ...calibration, fit: null })
    expect(spoilt.eco).toEqual(original.eco)
    // Un año de dos cifras se guardaba como el siglo pasado y dejaba el proyecto sin poder abrirse.
    for (const bad of ['"ayer"', '-22654230']) {
      const { project } = load(text.replace('"minutes":29000000', `"minutes":${bad}`))
      expect(project.design.calibration).toEqual({ ...calibration, readings: [] })
      expect(project.eco).toEqual(original.eco)
    }
  })

  it('guardar y cargar conserva todo, y el futuro es idéntico (§16.11)', () => {
    const original = sample(12)
    applyEcoAction(original.eco, original.design, { type: 'water', liters: 0.1 })
    const { project, ecoReset } = load(serializeProject(original))
    expect(ecoReset).toBe(false)
    expect(project).toEqual(original)
    advanceEcosystem(original.eco, original.design, 10 * DAY)
    advanceEcosystem(project.eco, project.design, 10 * DAY)
    expect(JSON.stringify(project.eco)).toBe(JSON.stringify(original.eco))
  })

  it('un registro con podas se guarda y se abre idéntico', () => {
    const original = sample(3)
    applyEcoAction(original.eco, original.design, { type: 'prune', ids: Object.keys(original.eco.plants) })
    expect(original.eco.events.filter((e) => e.kind === 'pruning').length).toBeGreaterThan(5)
    const { project, ecoReset } = load(serializeProject(original))
    expect(ecoReset).toBe(false)
    expect(project).toEqual(original)
  })

  it('un proyecto de la versión 1 se abre sin perder el ecosistema y empieza su historial', () => {
    const current = sample(12)
    const old = JSON.parse(serializeProject(current)) as any
    old.version = 1
    old.eco.version = 1
    delete old.eco.history
    delete old.eco.diagnoses
    withoutModes(old)
    for (const e of old.eco.events) delete e.data.species
    const { project, ecoReset } = load(JSON.stringify(old))
    expect(ecoReset).toBe(false)
    expect(project.version).toBe(PROJECT_VERSION)
    expect(project.eco.plants).toEqual(current.eco.plants)
    expect(project.eco.cells.soilWater).toEqual(current.eco.cells.soilWater)
    expect(project.eco.history.soil).toEqual([])
    // Lo que ya ocurría se diagnostica al abrir, sin esperar a que corra el tiempo.
    expect(project.eco.diagnoses.map((d) => d.kind)).toEqual(current.eco.diagnoses.map((d) => d.kind))
    advanceEcosystem(project.eco, project.design, 2 * DAY)
    expect(project.eco.history.soil).toHaveLength(48)
  })

  it('un proyecto de la versión 2 conserva todo y entra en el modo ecosistema', () => {
    const current = sample(12)
    const old = JSON.parse(serializeProject(current)) as any
    old.version = old.eco.version = 2
    withoutModes(old)
    const { project, ecoReset } = load(JSON.stringify(old))
    expect(ecoReset).toBe(false)
    expect(project).toMatchObject({ mode: 'ecosystem', viewHour: 12, version: PROJECT_VERSION })
    expect(project.design).toEqual(current.design)
    expect(project.eco.history).toEqual(current.eco.history)
    expect(project.eco.plants).toEqual(current.eco.plants)
    expect(project.eco.balance).toEqual({ hours: 0, best: 0 })
  })

  it('un proyecto de la versión 4 se abre sin perder nada', () => {
    const current = sample(12)
    const source = serializeProject(current)
    const { project, ecoReset } = load(JSON.stringify({ ...(JSON.parse(source) as object), version: 4 }))
    expect(ecoReset).toBe(false)
    const same = load(source).project
    expect(project.design).toEqual(same.design)
    for (const part of ['plants', 'history', 'events', 'balance', 'ledger'] as const) expect(project.eco[part]).toEqual(same.eco[part])
  })

  it('un proyecto de la versión 3 conserva su ecosistema y empieza sin fauna', () => {
    const current = sample(12)
    const old = JSON.parse(serializeProject(current)) as any
    old.version = old.eco.version = 3
    for (const id of ['springtails', 'isopods']) {
      delete old.eco.cells[id]
      delete old.eco.history[id]
    }
    const { project, ecoReset } = load(JSON.stringify(old))
    expect(ecoReset).toBe(false)
    // Al abrir se vuelve a diagnosticar, y con ello se refrescan la luz y la sombra: el resto no cambia.
    const { cells, history, plants, events, minutes, glassWater } = project.eco
    expect({ history, plants, events, minutes, glassWater }).toEqual({ history: current.eco.history, plants: current.eco.plants, events: current.eco.events, minutes: current.eco.minutes, glassWater: current.eco.glassWater })
    for (const id of ['soilWater', 'nutrients', 'organic', 'fungi', 'springtails', 'isopods'] as const) expect(cells[id]).toEqual(current.eco.cells[id])
  })

  it.each([
    ['una magnitud más corta que otra', (e: any) => e.history.light.pop()],
    ['un hueco en una medición', (e: any) => { e.history.soil[2] = null }],
    ['demasiadas muestras', (e: any) => { for (const k in e.history) e.history[k] = Array(900).fill(0.5) }],
    ['un diagnóstico de una planta que no existe', (e: any) => { e.diagnoses = [{ kind: 'drought', severity: 'notice', since: 0, seen: 0, plants: ['nadie'], data: {} }] }],
    ['un diagnóstico desconocido', (e: any) => { e.diagnoses = [{ kind: 'plaga', severity: 'notice', since: 0, seen: 0, plants: [], data: {} }] }],
  ])('historial o diagnósticos con %s: se conserva el diseño y se reinicia el ecosistema', (_, change) => {
    expect(load(tamper((r: any) => { change(r.eco) })).ecoReset).toBe(true)
  })

  it('admite un recipiente recién creado, sin sustrato ni elementos', () => {
    const design = createEmptyDesign('sphere', 4)
    const project = { ...sample(0), design, eco: createEcoState(design) }
    expect(load(serializeProject(project)).project).toEqual(project)
  })

  it.each([
    ['texto que no es JSON', '{"format":"dio'],
    ['un null', 'null'],
    ['otro formato', '{"format":"x","version":1}'],
    ['un recipiente desconocido', tamper((r: any) => { r.design.container = 'pecera' })],
    ['un relieve incompleto', tamper((r: any) => { r.design.terrain.heights.pop() })],
    ['un número perdido', tamper((r: any) => { r.design.elements[0].x = null })],
    ['una especie en otra categoría', tamper((r: any) => { r.design.elements[0].category = 'water' })],
    ['dos elementos con el mismo id', tamper((r: any) => { r.design.elements[1].id = r.design.elements[0].id })],
    ['un modo desconocido', tamper((r: any) => { r.mode = 'dios' })],
    ['una humedad fijada imposible', tamper((r: any) => { r.design.environment.heldHumidity = 3 })],
    ['una velocidad imposible', tamper((r: any) => { r.clock.speed = 3 })],
  ])('rechaza %s sin lanzar', (_, source) => {
    expect(parseProject(source)).toMatchObject({ ok: false, reason: 'damaged' })
  })

  it.each([
    ['falta una planta', (r: any) => { delete r.eco.plants[Object.keys(r.eco.plants)[0]!] }],
    ['hay un NaN en el suelo', (r: any) => { r.eco.cells.soilWater[100] = null }],
    ['es de otro recipiente', (r: any) => { r.eco.cells.active = r.eco.cells.active.map(() => 1) }],
    ['no existe', (r: any) => { delete r.eco }],
  ])('si el estado ecológico no sirve porque %s, salva el terrario', (_, change) => {
    const { project, ecoReset } = load(tamper(change))
    expect(ecoReset).toBe(true)
    expect(project.design).toEqual(sample(0).design)
    expect(project.eco.minutes).toBe(540)
  })

  it.each([
    ['agua negativa', (e: any) => { e.cells.soilWater[100] = -5 }],
    ['nutrientes negativos', (e: any) => { e.cells.nutrients[100] = -1 }],
    ['hongos fuera de escala', (e: any) => { e.cells.fungi[100] = 3 }],
    ['una salud imposible', (e: any) => { e.plants[Object.keys(e.plants)[0]!].health = -40 }],
    ['una expansión imposible', (e: any) => { e.plants[Object.keys(e.plants)[0]!].spread = 80 }],
    ['una edad imposible', (e: any) => { e.minutes = 1e15 }],
  ])('un ecosistema con %s empieza de nuevo y conserva el terrario', (_, change) => {
    const { project, ecoReset } = load(tamper((r: any) => { change(r.eco) }))
    expect(ecoReset).toBe(true)
    expect(project.design).toEqual(sample(0).design)
  })

  it('un avance pendiente desmesurado se queda en un año, y un relieve imposible no se abre', () => {
    const { project, ecoReset } = load(tamper((r: any) => { r.clock.queuedMinutes = 1e12 }))
    expect(ecoReset).toBe(false)
    expect(project.clock.queuedMinutes).toBe(365 * DAY)
    expect(parseProject(tamper((r: any) => { r.design.terrain.heights[5] = 1e6 }))).toMatchObject({ ok: false, reason: 'damaged' })
  })

  it('no abre un archivo de una versión futura', () => {
    expect(parseProject(tamper((r: any) => { r.version = PROJECT_VERSION + 1 }))).toMatchObject({ ok: false, reason: 'newer' })
  })

  it('encadena migraciones y falla si falta una', () => {
    const steps = { 1: (o: any) => ({ ...o, a: o.old }), 2: (o: any) => ({ ...o, b: o.a * 2 }) }
    expect(migrate({ version: 1, old: 4 }, 3, steps)).toMatchObject({ version: 3, a: 4, b: 8 })
    expect(() => migrate({ version: 1 }, 3, { 1: steps[1] })).toThrow('no hay migración')
    for (let v = 1; v < PROJECT_VERSION; v++) expect(MIGRATIONS[v]).toBeTypeOf('function')
  })
})

describe('almacén', () => {
  const setup = () => {
    const storage = new MemoryStorage()
    return { storage, store: new ProjectStore(() => storage) }
  }

  it('cada guardado sube la revisión y detecta a otra pestaña', () => {
    const { store } = setup()
    const p = sample(0)
    expect(store.save(p)).toEqual({ ok: true, revision: 1 })
    expect(store.save({ ...p, revision: 1, name: 'A' })).toEqual({ ok: true, revision: 2 })
    expect(store.save({ ...p, revision: 1, name: 'B' })).toEqual({ ok: false, reason: 'conflict' })
    expect(store.read('p1')).toMatchObject({ ok: true, project: { name: 'A' } })
  })

  it('no resucita un proyecto eliminado en otra pestaña', () => {
    const { store } = setup()
    store.save(sample(0))
    store.remove('p1')
    expect(store.save({ ...sample(0), revision: 1 })).toEqual({ ok: false, reason: 'conflict' })
  })

  it('sin espacio avisa y conserva la versión anterior', () => {
    const { store, storage } = setup()
    store.save({ ...sample(0), name: 'Anterior' })
    storage.quota = 1000
    expect(store.save({ ...sample(1), revision: 1, name: 'Nueva' })).toEqual({ ok: false, reason: 'full' })
    expect(store.read('p1')).toMatchObject({ project: { name: 'Anterior' } })
  })

  it('sin almacenamiento no lanza', () => {
    const store = new ProjectStore(() => { throw new DOMException('no', 'SecurityError') })
    expect(store.save(sample(0))).toEqual({ ok: false, reason: 'unavailable' })
    expect(store.list()).toEqual([])
    expect(store.lastId()).toBeNull()
    expect(store.isEmpty).toBe(true)
  })

  it('lista por fecha, con los dañados al final y sin claves ajenas', () => {
    const { store, storage } = setup()
    store.save({ ...sample(0, 'viejo'), updatedAt: 10 })
    storage.setItem('diorama.project.roto', '{')
    store.save({ ...sample(0, 'nuevo'), updatedAt: 20 })
    storage.setItem('diorama.preferences.v1', '{}')
    expect(store.list().map((e) => [e.id, e.failure])).toEqual([['nuevo', undefined], ['viejo', undefined], ['roto', 'damaged']])
  })
})

describe('nombre de archivo', () => {
  it('quita lo que algún sistema no admite y nunca queda vacío', () => {
    expect(fileName('Selva: día 3/4?')).toBe('Selva día 3 4.diorama.json')
    expect(fileName('  ...  ')).toBe('terrario.diorama.json')
    expect(fileName('CON')).toBe('CON_.diorama.json')
    expect(fileName('Año húmedo', '.csv')).toBe('Año húmedo.csv')
  })
})
