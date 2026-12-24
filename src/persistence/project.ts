import { BIOME_IDS } from '@/domain/biomes'
import { type Calibration, type CalibrationError, type CalibrationFactors, FACTOR_IDS, FACTOR_RANGE, MAGNITUDES, MAX_READINGS, type Reading } from '@/domain/calibration'
import { CATALOG } from '@/domain/catalog'
import { CONTAINERS } from '@/domain/containers'
import { SPECIES } from '@/domain/species'
import type { ContainerKind, DioramaDesign, DioramaElement, PlantSpeciesId, SubstrateMaterial } from '@/domain/types'
import { createEcoState, reviewDiagnoses } from '@/ecology'
import { createHistory } from '@/ecology/history'
import { type EcoCells, type EcoState, HISTORY_CAPACITY, HISTORY_KEYS, SEVERITIES, STRESS_FACTORS, SYSTEM_DIAGNOSES } from '@/ecology/types'
import { flag, InvalidData, list, number, numbers, oneOf, record, text, type Json } from './check'

export const PROJECT_VERSION = 4

/** Modos de uso (§13). */
export const PROJECT_MODES = ['creative', 'ecosystem', 'experiment'] as const
export type Mode = (typeof PROJECT_MODES)[number]
/** Hora con la que se ilumina el modo creativo, donde el tiempo no corre. */
export const DEFAULT_VIEW_HOUR = 12

export const PROJECT_SPEEDS = [1, 5, 20, 100] as const

/** Un proyecto tal como se guarda. Cualquier cambio de forma exige subir PROJECT_VERSION y añadir su migración. */
export interface Project {
  format: 'diorama'
  version: typeof PROJECT_VERSION
  id: string
  name: string
  /** Fechas en milisegundos desde 1970. */
  createdAt: number
  updatedAt: number
  /** Sube con cada guardado: delata que otra pestaña ha escrito el mismo proyecto. */
  revision: number
  origin: 'new' | 'demo'
  mode: Mode
  viewHour: number
  /** Tamaño con el que arrancan las plantas al reiniciar el ecosistema. */
  plantSize: number
  clock: { speed: (typeof PROJECT_SPEEDS)[number]; paused: boolean; queuedMinutes: number }
  design: DioramaDesign
  eco: EcoState
  /** Imagen reducida de la escena (data URL). */
  thumbnail?: string
}

type Migration = (old: Json) => Json

/**
 * Migraciones por versión de partida: MIGRATIONS[n] convierte un archivo de la versión n en la n + 1.
 * Se aplican encadenadas y sobre datos aún sin validar.
 */
export const MIGRATIONS: Readonly<Record<number, Migration>> = {
  // La 2 añade el historial de mediciones y los diagnósticos: empiezan vacíos.
  1: (old) => ({ ...old, eco: { ...(old.eco as Json | undefined), version: 2, history: createHistory(), diagnoses: [] } }),
  // La 3 añade los modos de uso, la racha de equilibrio y el control de la humedad del aire.
  2: (old) => ({ ...old, mode: 'ecosystem', viewHour: DEFAULT_VIEW_HOUR, design: withHeldHumidity(old.design), eco: { ...(old.eco as Json | undefined), version: 3, balance: { hours: 0, best: 0 } } }),
  // La 4 añade la fauna del suelo: no había ninguna.
  3: (old) => ({ ...old, eco: withoutFauna(old.eco) }),
}

function withoutFauna(value: unknown): Json {
  const eco = { ...(value as Json | undefined), version: 4 } as Json
  const none = (like: unknown) => (Array.isArray(like) ? like.map(() => 0) : [])
  const { cells, history } = eco as { cells?: Json; history?: Json }
  return {
    ...eco,
    cells: { ...cells, springtails: none(cells?.fungi), isopods: none(cells?.fungi) },
    history: { ...history, springtails: none(history?.soil), isopods: none(history?.soil) },
  }
}

export type ParseFailure = 'damaged' | 'newer'
export type ParseResult =
  | { ok: true; project: Project; /** El estado ecológico no era utilizable y se ha empezado de nuevo. */ ecoReset: boolean }
  | { ok: false; reason: ParseFailure; detail: string }

function withHeldHumidity(design: unknown): Json {
  const d = record(design, 'design')
  return { ...d, environment: { ...record(d.environment, 'design.environment'), heldHumidity: null } }
}

export function migrate(raw: Json, target: number = PROJECT_VERSION, migrations = MIGRATIONS): Json {
  let current = raw
  for (let v = number(raw.version, 'version', 1); v < target; v++) {
    const step = migrations[v]
    if (!step) throw new InvalidData(`version: no hay migración desde la ${v}`)
    current = { ...step(current), version: v + 1 }
  }
  return current
}

export const serializeProject = (project: Project): string => JSON.stringify(project)

/** Diseño llegado en un enlace: las mismas comprobaciones que el de un archivo. */
export const readSharedDesign = (value: unknown): DioramaDesign => readDesign(value)

export function parseProject(source: string): ParseResult {
  try {
    const raw = record(JSON.parse(source), 'proyecto')
    if (raw.format !== 'diorama') throw new InvalidData('formato: no es un proyecto de DIORAMA')
    if (number(raw.version, 'version', 1) > PROJECT_VERSION) return { ok: false, reason: 'newer', detail: `versión ${String(raw.version)}` }
    const data = migrate(raw)
    const outdated = raw.version !== PROJECT_VERSION
    const design = readDesign(data.design)
    const plantSize = number(data.plantSize, 'plantSize', 0.05, 1)
    const clock = record(data.clock, 'clock')
    let eco: EcoState
    let ecoReset = false
    try {
      eco = readEco(data.eco, design)
      if (outdated) reviewDiagnoses(eco, design)
    } catch {
      // Lo que ha construido el usuario vale más que la simulación: se conserva y el ecosistema empieza de nuevo.
      eco = createEcoState(design, { startMinutes: START_MINUTES, plantSize })
      ecoReset = true
    }
    return {
      ok: true, ecoReset,
      project: {
        format: 'diorama', version: PROJECT_VERSION, id: text(data.id, 'id'), name: text(data.name, 'name'),
        createdAt: number(data.createdAt, 'createdAt', 0), updatedAt: number(data.updatedAt, 'updatedAt', 0), revision: number(data.revision, 'revision', 0),
        origin: oneOf(data.origin, ['new', 'demo'] as const, 'origin'), plantSize,
        mode: oneOf(data.mode, PROJECT_MODES, 'mode'), viewHour: number(data.viewHour, 'viewHour', 0, 24),
        clock: {
          speed: oneOf(clock.speed, PROJECT_SPEEDS, 'clock.speed'), paused: flag(clock.paused, 'clock.paused'),
          queuedMinutes: number(clock.queuedMinutes, 'clock.queuedMinutes', 0),
        },
        design, eco,
        ...(typeof data.thumbnail === 'string' && data.thumbnail.startsWith('data:image/') ? { thumbnail: data.thumbnail } : {}),
      },
    }
  } catch (error) {
    return { ok: false, reason: 'damaged', detail: error instanceof Error ? error.message : String(error) }
  }
}

/** Hora a la que empieza un ecosistema: las nueve de la mañana del primer día. */
export const START_MINUTES = 9 * 60

const VARIANTS = new Map<unknown, DioramaElement['category']>(CATALOG.map((i) => [i.id, i.category]))
const MATERIALS: readonly SubstrateMaterial[] = ['gravel', 'sand', 'organic', 'soil']
const MAX_COORDINATE = 10

function readDesign(value: unknown): DioramaDesign {
  const d = record(value, 'design')
  const terrain = record(d.terrain, 'design.terrain')
  const size = number(terrain.size, 'design.terrain.size', 2, 512)
  const environment = record(d.environment, 'design.environment')
  const ids = new Set<string>()
  return {
    ...(d.biome === undefined ? {} : { biome: oneOf(d.biome, BIOME_IDS, 'design.biome') }),
    container: oneOf(d.container, Object.keys(CONTAINERS) as ContainerKind[], 'design.container'),
    substrate: list(d.substrate, 'design.substrate').map((l, i) => {
      const layer = record(l, `design.substrate[${i}]`)
      return { material: oneOf(layer.material, MATERIALS, `design.substrate[${i}].material`), thickness: number(layer.thickness, `design.substrate[${i}].thickness`, 0, 5) }
    }),
    terrain: { size, halfExtent: number(terrain.halfExtent, 'design.terrain.halfExtent', 0.1, MAX_COORDINATE), heights: numbers(terrain.heights, 'design.terrain.heights', size * size) },
    elements: list(d.elements, 'design.elements').map((e, i) => {
      const element = readElement(e, `design.elements[${i}]`)
      if (ids.has(element.id)) throw new InvalidData(`design.elements[${i}].id: repetido`)
      ids.add(element.id)
      return element
    }),
    environment: {
      roomTemperature: number(environment.roomTemperature, 'environment.roomTemperature', -50, 80),
      temperatureSwing: number(environment.temperatureSwing, 'environment.temperatureSwing', 0, 50),
      lightIntensity: number(environment.lightIntensity, 'environment.lightIntensity', 0, 5),
      photoperiod: number(environment.photoperiod, 'environment.photoperiod', 0, 24),
      ventilation: number(environment.ventilation, 'environment.ventilation', 0, 1),
      heldHumidity: environment.heldHumidity === null ? null : number(environment.heldHumidity, 'environment.heldHumidity', 0, 1),
    },
    seed: number(d.seed, 'design.seed'),
    ...(d.calibration === undefined ? {} : { calibration: readCalibration(d.calibration) }),
  }
}

function readCalibration(value: unknown): Calibration {
  const c = record(value, 'design.calibration')
  const items = list(c.readings, 'calibration.readings')
  if (items.length > MAX_READINGS) throw new InvalidData('calibration.readings: demasiadas')
  const maybe = (v: unknown, path: string, low: number, high: number) => (v === null ? null : number(v, path, low, high))
  const readings = items.map((item, i): Reading => {
    const path = `calibration.readings[${i}]`
    const r = record(item, path)
    return {
      minutes: number(r.minutes, `${path}.minutes`, 0), temperature: maybe(r.temperature, `${path}.temperature`, -40, 80),
      humidity: maybe(r.humidity, `${path}.humidity`, 0, 1), soil: maybe(r.soil, `${path}.soil`, 0, 1.5), water: maybe(r.water, `${path}.water`, 0, 50),
    }
  })
  if (c.fit === null) return { readings, fit: null }
  const fit = record(c.fit, 'calibration.fit')
  const factors = record(fit.factors, 'calibration.fit.factors')
  const error = (v: unknown, path: string) => {
    const e = record(v, path)
    return Object.fromEntries(MAGNITUDES.map((m) => [m, maybe(e[m], `${path}.${m}`, 0, 1000)])) as CalibrationError
  }
  return {
    readings,
    fit: {
      factors: Object.fromEntries(FACTOR_IDS.map((id) => [id, number(factors[id], `calibration.fit.factors.${id}`, ...FACTOR_RANGE[id])])) as unknown as CalibrationFactors,
      before: error(fit.before, 'calibration.fit.before'), after: error(fit.after, 'calibration.fit.after'), readings: number(fit.readings, 'calibration.fit.readings', 0),
    },
  }
}

function readElement(value: unknown, path: string): DioramaElement {
  const e = record(value, path)
  const category = VARIANTS.get(e.variant)
  if (!category || category !== e.category) throw new InvalidData(`${path}: elemento desconocido`)
  const [rx, ry, rz] = numbers(e.rotation, `${path}.rotation`, 3) as [number, number, number]
  return {
    id: text(e.id, `${path}.id`), category, variant: e.variant,
    x: number(e.x, `${path}.x`, -MAX_COORDINATE, MAX_COORDINATE), z: number(e.z, `${path}.z`, -MAX_COORDINATE, MAX_COORDINATE),
    yOffset: number(e.yOffset, `${path}.yOffset`, -MAX_COORDINATE, MAX_COORDINATE), rotation: [rx, ry, rz],
    scale: number(e.scale, `${path}.scale`, 0.01, 10), seed: number(e.seed, `${path}.seed`),
  } as DioramaElement
}

const EVENT_KINDS = ['watering', 'fungi', 'new-leaf', 'deterioration', 'death', 'environment', 'decomposition', 'condensation', 'adjustment', 'balance', 'fauna'] as const
const PLANT_NUMBERS = ['size', 'health', 'hydration', 'daysDead', 'ageDays', 'spread', 'lightAverage', 'growthPerDay', 'stress', 'leaves'] as const
const ECO_NUMBERS = ['minutes', 'rng', 'glassTemperature', 'glassWater', 'condensation', 'drainageWater', 'daylight', 'nextEventId'] as const

/**
 * Comprueba el estado ecológico contra el que tendría un ecosistema recién creado con ese diseño: mismas
 * celdas, mismas plantas y mismas charcas. No lo reconcilia: un archivo correcto debe continuar idéntico.
 */
function readEco(value: unknown, design: DioramaDesign): EcoState {
  const s = record(value, 'eco')
  oneOf(s.version, [4], 'eco.version')
  const model = createEcoState(design)
  for (const key of ECO_NUMBERS) number(s[key], `eco.${key}`, key === 'glassTemperature' ? -Infinity : 0)
  const cells = record(s.cells, 'eco.cells')
  for (const key of Object.keys(model.cells) as (keyof EcoCells)[]) numbers(cells[key], `eco.cells.${key}`, model.cells[key].length)
  if (model.cells.active.some((a, i) => a !== (cells.active as number[])[i])) throw new InvalidData('eco.cells.active: es de otro recipiente')
  const air = record(s.air, 'eco.air')
  for (const key of ['temperature', 'vapor', 'humidity']) number(air[key], `eco.air.${key}`)
  const ledger = record(s.ledger, 'eco.ledger')
  for (const key of ['input', 'lost']) number(ledger[key], `eco.ledger.${key}`)

  const balance = record(s.balance, 'eco.balance')
  for (const key of ['hours', 'best']) number(balance[key], `eco.balance.${key}`, 0)

  const ponds = record(s.ponds, 'eco.ponds')
  sameKeys(ponds, model.ponds, 'eco.ponds')
  for (const [id, liters] of Object.entries(ponds)) number(liters, `eco.ponds.${id}`, 0)

  const plants = record(s.plants, 'eco.plants')
  sameKeys(plants, model.plants, 'eco.plants')
  for (const [id, raw] of Object.entries(plants)) {
    const path = `eco.plants.${id}`
    const p = record(raw, path)
    if (p.id !== id || oneOf(p.species, Object.keys(SPECIES) as PlantSpeciesId[], `${path}.species`) !== model.plants[id]!.species) throw new InvalidData(`${path}: no corresponde al diseño`)
    for (const key of PLANT_NUMBERS) number(p[key], `${path}.${key}`)
    flag(p.alive, `${path}.alive`)
    if (p.limiting !== null) oneOf(p.limiting, STRESS_FACTORS, `${path}.limiting`)
  }
  list(s.fungi, 'eco.fungi').forEach((raw, i) => {
    const f = record(raw, `eco.fungi[${i}]`)
    text(f.id, `eco.fungi[${i}].id`)
    for (const key of ['x', 'z', 'size', 'ageDays', 'seed']) number(f[key], `eco.fungi[${i}].${key}`)
  })
  list(s.events, 'eco.events').forEach((raw, i) => {
    const e = record(raw, `eco.events[${i}]`)
    number(e.id, `eco.events[${i}].id`)
    number(e.minutes, `eco.events[${i}].minutes`)
    oneOf(e.kind, EVENT_KINDS, `eco.events[${i}].kind`)
    record(e.data, `eco.events[${i}].data`)
  })
  const history = record(s.history, 'eco.history')
  const samples = list(history.soil, 'eco.history.soil').length
  if (samples > HISTORY_CAPACITY) throw new InvalidData('eco.history: demasiadas muestras')
  for (const key of HISTORY_KEYS) {
    list(history[key], `eco.history.${key}`, samples).forEach((v, i) => {
      if (!(key === 'health' && v === null)) number(v, `eco.history.${key}[${i}]`)
    })
  }
  list(s.diagnoses, 'eco.diagnoses').forEach((raw, i) => {
    const d = record(raw, `eco.diagnoses[${i}]`)
    oneOf(d.kind, [...STRESS_FACTORS, ...SYSTEM_DIAGNOSES], `eco.diagnoses[${i}].kind`)
    oneOf(d.severity, SEVERITIES, `eco.diagnoses[${i}].severity`)
    number(d.since, `eco.diagnoses[${i}].since`)
    number(d.seen, `eco.diagnoses[${i}].seen`)
    for (const id of list(d.plants, `eco.diagnoses[${i}].plants`)) if (!Object.hasOwn(plants, text(id, 'id'))) throw new InvalidData(`eco.diagnoses[${i}]: planta desconocida`)
    record(d.data, `eco.diagnoses[${i}].data`)
  })
  return s as unknown as EcoState
}

function sameKeys(a: object, b: object, path: string): void {
  const keys = Object.keys(a)
  if (keys.length !== Object.keys(b).length || keys.some((k) => !Object.hasOwn(b, k))) throw new InvalidData(`${path}: no corresponde al diseño`)
}
