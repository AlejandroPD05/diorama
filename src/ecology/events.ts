import type { FaunaId } from '@/domain/fauna'
import { dewPoint, vaporPressure } from './climate'
import { type Grid, saturation } from './grid'
import {
  CONDENSATION_EVENT_COOLDOWN, CONDENSATION_EVENT_LEVEL, COOL_SAMPLE_HOUR, DETERIORATION_EVENT_COOLDOWN, DETERIORATION_LEVELS,
  ENVIRONMENT_LEVELS, EVENT_CAPACITY, FUNGI_EVENT_COOLDOWN, LEAF_EVENT_COOLDOWN, REMAINS_SIZE, WARM_SAMPLE_HOUR, WATERING_MERGE_MINUTES,
} from './params'
import { type AdjustableMetric, type EcoEvent, type EcoEventKind, type EcoState, type FaunaCause, type FungusBody, MINUTES_PER_DAY, type PlantState } from './types'

/**
 * Registro de sucesos. No hay memoria auxiliar: los enfriamientos y la histéresis se leen del propio
 * registro, así que guardar y reanudar no cambia lo que se anota.
 *
 * Claves de `data` por tipo (las de una planta llevan además `species`):
 *  watering       liters, soilMoisture
 *  fungi          fungusId, x, z, soilMoisture, organic, count
 *  new-leaf       leaves, size, growthPerDay
 *  deterioration  health, stress, factor (StressFactor | 'none')
 *  death          ageDays, size, factor
 *  environment    metric ('humidity' | 'temperature' | 'soil' | 'fertilizer'), level ('low' | 'normal' | 'high'), value, threshold
 *  decomposition  stage ('half' | 'remains'), daysDead, size
 *  condensation   glassTemperature, dewPoint, grams
 *  adjustment     metric (AdjustableMetric), value: magnitud fijada a mano
 *  balance        stage ('reached' | 'lost'), days, cause (solo al perderlo; ver balance.ts)
 *  pruning        before, after: tamaño antes y después
 *  fauna          fauna (FaunaId), stage ('introduced' | 'settled' | 'extinct'), count, cause (FaunaCause, solo al extinguirse)
 */
export type EnvironmentMetric = keyof typeof ENVIRONMENT_LEVELS
export type EnvironmentLevel = 'low' | 'normal' | 'high'
const METRICS = Object.keys(ENVIRONMENT_LEVELS)

export function pushEvent(state: EcoState, kind: EcoEventKind, data: EcoEvent['data'], elementId?: string): void {
  const event: EcoEvent = { id: state.nextEventId++, minutes: state.minutes, kind, data }
  if (elementId !== undefined) event.elementId = elementId
  state.events.push(event)
  while (state.events.length > EVENT_CAPACITY) state.events.splice(oldestDisposable(state), 1)
}

/**
 * Índice del suceso más antiguo prescindible. El último aviso de cada magnitud ambiental se conserva: es la
 * memoria de la histéresis, y al perderlo se repetiría el aviso o se callaría la vuelta a la normalidad.
 */
function oldestDisposable(state: EcoState): number {
  const current = METRICS.map((metric) => lastReading(state, metric))
  return Math.max(0, state.events.findIndex((e) => !current.includes(e)))
}

function lastEvent(state: EcoState, kind: EcoEventKind, elementId?: string): EcoEvent | undefined {
  return state.events.findLast((e) => e.kind === kind && e.elementId === elementId)
}

const cooling = (state: EcoState, cooldown: number, kind: EcoEventKind, elementId?: string): boolean => {
  const last = lastEvent(state, kind, elementId)
  return last !== undefined && state.minutes - last.minutes < cooldown
}

export function meanSaturation(state: EcoState, grid: Grid): number {
  let sum = 0
  for (const c of grid.active) sum += saturation(state.cells.soilWater[c], grid.capacity[c])
  return grid.active.length > 0 ? sum / grid.active.length : 0
}

export function recordWatering(state: EcoState, grid: Grid, liters: number): void {
  const last = state.events.at(-1)
  const soilMoisture = meanSaturation(state, grid)
  // Un gesto de riego llega como muchas aportaciones pequeñas: se anota como un único riego.
  if (last?.kind === 'watering' && state.minutes - last.minutes < WATERING_MERGE_MINUTES) {
    last.data = { liters: Number(last.data.liters) + liters, soilMoisture }
    return
  }
  pushEvent(state, 'watering', { liters, soilMoisture })
}

export function recordFungus(state: EcoState, body: FungusBody, c: number, grid: Grid): void {
  if (cooling(state, FUNGI_EVENT_COOLDOWN, 'fungi')) return
  pushEvent(state, 'fungi', {
    fungusId: body.id, x: body.x, z: body.z, count: state.fungi.length,
    soilMoisture: saturation(state.cells.soilWater[c], grid.capacity[c]), organic: state.cells.organic[c] / grid.cellArea,
  })
}

export function recordNewLeaf(state: EcoState, p: PlantState): void {
  if (cooling(state, LEAF_EVENT_COOLDOWN, 'new-leaf', p.id)) return
  pushEvent(state, 'new-leaf', { species: p.species, leaves: p.leaves, size: p.size, growthPerDay: p.growthPerDay }, p.id)
}

export function recordDeterioration(state: EcoState, p: PlantState, before: number): void {
  if (!DETERIORATION_LEVELS.some((level) => before >= level && p.health < level)) return
  if (cooling(state, DETERIORATION_EVENT_COOLDOWN, 'deterioration', p.id)) return
  pushEvent(state, 'deterioration', { species: p.species, health: p.health, stress: p.stress, factor: p.limiting ?? 'none' }, p.id)
}

export function recordDeath(state: EcoState, p: PlantState): void {
  pushEvent(state, 'death', { species: p.species, ageDays: p.ageDays, size: p.size, factor: p.limiting ?? 'none' }, p.id)
}

export function recordPruning(state: EcoState, p: PlantState, before: number): void {
  pushEvent(state, 'pruning', { species: p.species, before, after: p.size }, p.id)
}

const HALF_DECAYED_DAYS = 7

/** Una planta sustituida conserva su id: solo valen los sucesos de esta muerte. */
const isDecompositionNoted = (state: EcoState, p: PlantState): boolean =>
  (lastEvent(state, 'decomposition', p.id)?.minutes ?? -Infinity) >= state.minutes - p.daysDead * MINUTES_PER_DAY

export function recordDecomposition(state: EcoState, p: PlantState, sizeBefore: number): void {
  if (sizeBefore >= REMAINS_SIZE && p.size < REMAINS_SIZE) {
    pushEvent(state, 'decomposition', { species: p.species, stage: 'remains', daysDead: p.daysDead, size: p.size }, p.id)
  } else if (p.size >= REMAINS_SIZE && p.daysDead >= HALF_DECAYED_DAYS && !isDecompositionNoted(state, p)) {
    pushEvent(state, 'decomposition', { species: p.species, stage: 'half', daysDead: p.daysDead, size: p.size }, p.id)
  }
}

export function recordCondensation(state: EcoState, grid: Grid, before: number): void {
  if (before >= CONDENSATION_EVENT_LEVEL || state.condensation < CONDENSATION_EVENT_LEVEL) return
  if (cooling(state, CONDENSATION_EVENT_COOLDOWN, 'condensation')) return
  pushEvent(state, 'condensation', {
    glassTemperature: state.glassTemperature, dewPoint: dewPoint(vaporPressure(state, grid)), grams: state.glassWater * 1000,
  })
}

const lastReading = (state: EcoState, metric: string): EcoEvent | undefined =>
  state.events.findLast((e) => e.kind === 'environment' && e.data.metric === metric)

function previousLevel(state: EcoState, metric: EnvironmentMetric): EnvironmentLevel {
  const level = lastReading(state, metric)?.data.level
  return level === 'low' || level === 'high' ? level : 'normal'
}

/** Compara la lectura con el último nivel anotado; el margen evita que oscile en torno al umbral. */
function checkLevel(state: EcoState, metric: EnvironmentMetric, value: number, side: 'low' | 'high'): void {
  const { margin, [side]: threshold } = ENVIRONMENT_LEVELS[metric]
  const previous = previousLevel(state, metric)
  const beyond = side === 'low' ? value < threshold : value > threshold
  const recovered = side === 'low' ? value > threshold + margin : value < threshold - margin
  if (beyond && previous !== side) pushEvent(state, 'environment', { metric, level: side, value, threshold })
  else if (recovered && previous === side) pushEvent(state, 'environment', { metric, level: 'normal', value, threshold })
}

const crossedHour = (minutes: number, step: number, hour: number): boolean => {
  const day = (m: number) => Math.floor((m - hour * 60) / MINUTES_PER_DAY)
  return day(minutes) !== day(minutes - step)
}

/**
 * Cambios sostenidos del ambiente. Se leen a la hora menos favorable para superar cada umbral: si el
 * aire está seco incluso al amanecer, o caliente incluso de madrugada, lo ha estado todo el día.
 */
export function recordEnvironment(state: EcoState, grid: Grid, step: number): void {
  if (crossedHour(state.minutes, step, COOL_SAMPLE_HOUR)) {
    checkLevel(state, 'humidity', state.air.humidity, 'low')
    checkLevel(state, 'temperature', state.air.temperature, 'high')
    const soil = meanSaturation(state, grid)
    checkLevel(state, 'soil', soil, 'low')
    checkLevel(state, 'soil', soil, 'high')
  }
  if (crossedHour(state.minutes, step, WARM_SAMPLE_HOUR)) {
    checkLevel(state, 'humidity', state.air.humidity, 'high')
    checkLevel(state, 'temperature', state.air.temperature, 'low')
  }
}

/** Arrastrar un control son muchas órdenes: las seguidas sobre la misma magnitud son un solo suceso. */
export function recordAdjustment(state: EcoState, metric: AdjustableMetric, value: number): void {
  const last = state.events.findLast((e) => e.kind === 'adjustment' && e.data.metric === metric)
  if (last && state.minutes - last.minutes < WATERING_MERGE_MINUTES) last.data = { metric, value }
  else pushEvent(state, 'adjustment', { metric, value })
}

export function recordFauna(state: EcoState, fauna: FaunaId, stage: 'introduced' | 'settled' | 'extinct', count: number, cause?: FaunaCause): void {
  const last = state.events.at(-1)
  // Soltar varias tandas seguidas es una sola introducción.
  if (stage === 'introduced' && last?.kind === 'fauna' && last.data.fauna === fauna && last.data.stage === stage && state.minutes - last.minutes < WATERING_MERGE_MINUTES) {
    last.data = { ...last.data, count: Number(last.data.count) + count }
    return
  }
  pushEvent(state, 'fauna', { fauna, stage, count, ...(cause ? { cause } : {}) })
}

export function recordDrainage(state: EcoState, liters: number): void {
  pushEvent(state, 'environment', { metric: 'drained', level: 'normal', value: liters, threshold: 0 })
}

export function recordFertilizer(state: EcoState, units: number, value: number): void {
  pushEvent(state, 'environment', { metric: 'fertilizer', level: 'normal', units, value, threshold: 1 })
}
