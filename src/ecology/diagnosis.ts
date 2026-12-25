import { clamp01 } from '@/core/math'
import { FAUNA_IDS } from '@/domain/fauna'
import type { EnvironmentSettings } from '@/domain/types'
import type { Tolerance } from '@/domain/species'
import { meanSaturation } from './events'
import { faunaCount, faunaLimit } from './fauna'
import { type Grid, saturation } from './grid'
import { dailyMeanLight, overlapFraction } from './light'
import {
  DIAGNOSIS_LINGER, DRYING, FAUNA_DECLINE, FLOOD_LEAVE, FLOOD_MARGIN, FRUITING_BIOMASS, FUNGI_SHARE, IMPOVERISHING, NOTABLE_STRESS, REMAINS_SIZE, SEVERITY, SHADE_HEIGHT_RANGE,
} from './params'
import { surroundings, tensions } from './plants'
import { rootFertility } from './nutrients'
import { type AdjustableMetric, type Diagnosis, type DiagnosisKind, type EcoState, HISTORY_INTERVAL, MINUTES_PER_DAY, type PlantState, type Severity, STRESS_FACTORS, type StressFactor } from './types'

/**
 * Diagnósticos: qué pasa ahora y por qué, leído del propio modelo. Cada tipo aparece una sola vez mientras dura
 * su causa y conserva la hora en la que empezó. Para entrar hace falta superar un umbral mayor que para salir:
 * así no parpadean. Los de planta, además,
 * se mantienen un día sin su causa (`seen` queda atrás): la luz o el calor de un mediodía no son un problema nuevo cada
 * mañana. Los textos se componen en la interfaz a partir de `data`.
 *
 * Claves de `data`:
 *  factores de planta   value (lo que recibe la más afectada), need (lo que pide), count
 *  light-low            además cause ('plants' | 'objects' | 'room') y shader (id de la planta que más tapa)
 *  soil-drying          value, perDay, days (hasta que la especie más exigente lo note), species
 *  nutrients-falling    value, perDay, days (hasta la escasez)
 *  waterlogged-base     excess (L), capacity (L)
 *  fungi-favourable     share (fracción del suelo), bodies, soil, organic
 *  decomposing          count
 *  fauna-declining      fauna (FaunaId), count, perDay, cause (FaunaCause), value (medida de esa causa donde viven)
 */
export function updateDiagnoses(state: EcoState, grid: Grid, env: EnvironmentSettings): void {
  const previous = new Map(state.diagnoses.map((d) => [d.kind, d.since]))
  const found = [
    ...plantFactors(state, grid, previous, dailyMeanLight(env)), drying(state, grid, previous), impoverishing(state, previous), flooded(state, grid, previous),
    fungi(state, grid, previous), decomposing(state), declining(state, grid, previous),
  ].filter((d) => d !== null)
  const has = (kind: DiagnosisKind) => found.some((d) => d.kind === kind)
  const lingering = state.diagnoses.filter((d) => isPlantFactor(d.kind) && !has(d.kind) && state.minutes - d.seen < DIAGNOSIS_LINGER
    && d.plants.every((id) => state.plants[id]?.alive))
  state.diagnoses = found
    // La previsión sobra cuando el problema ya está aquí.
    .filter((d) => !(d.kind === 'soil-drying' && has('drought')) && !(d.kind === 'nutrients-falling' && has('nutrients')))
    .map((d): Diagnosis => ({ ...d, since: previous.get(d.kind) ?? state.minutes, seen: state.minutes }))
    .concat(lingering)
    .sort((a, b) => RANK[b.severity] - RANK[a.severity] || a.since - b.since)
}

const isPlantFactor = (kind: DiagnosisKind) => (STRESS_FACTORS as readonly string[]).includes(kind)

type Finding = Omit<Diagnosis, 'since' | 'seen'>
type Previous = ReadonlyMap<DiagnosisKind, number>
const RANK: Record<Severity, number> = { info: 0, notice: 1, warning: 2, critical: 3 }

/** ¿Se debe el problema de luz solo a la inercia de su media? Con la luz y la sombra de ahora ya no lo habría. */
const isPastLight = (grid: Grid, index: number, factor: StressFactor, roomLight: number): boolean => {
  const [, low, high] = grid.plants[index]!.spec.light
  const received = roomLight * grid.scratch.shade[index]!
  return (factor === 'light-low' && received >= low) || (factor === 'light-high' && received <= high)
}

function plantFactors(state: EcoState, grid: Grid, previous: Previous, roomLight: number): Finding[] {
  const groups = new Map<StressFactor, { index: number; plant: PlantState; stress: number }[]>()
  grid.plants.forEach((g, index) => {
    const plant = state.plants[g.id]
    if (!plant?.alive) return
    // Todos los factores, no solo el dominante: el motor frena el crecimiento con cada uno.
    for (const { factor, stress } of tensions(state, grid, index)) {
      if (stress < (previous.has(factor) ? NOTABLE_STRESS.leave : NOTABLE_STRESS.enter) || isPastLight(grid, index, factor, roomLight)) continue
      groups.set(factor, [...(groups.get(factor) ?? []), { index, plant, stress }])
    }
  })
  return [...groups].map(([kind, list]) => {
    list.sort((a, b) => b.stress - a.stress)
    const worst = list[0]!
    // La mala salud se achaca al factor que manda en esa planta.
    const health = Math.min(1, ...list.filter((x) => x.plant.limiting === kind).map((x) => x.plant.health))
    // La tensión por falta de espacio tiene un techo propio de cada especie (1 − crowdingTolerance): en las sensibles roza
    // el umbral aunque la planta esté sana. Solo es grave si le cuesta la salud.
    const stress = kind === 'crowding' ? 0 : worst.stress
    const severity: Severity =
      stress >= SEVERITY.critical.stress || health < SEVERITY.critical.health ? 'critical'
      : stress >= SEVERITY.warning.stress || health < SEVERITY.warning.health ? 'warning' : 'notice'
    return { kind, severity, plants: list.map((x) => x.plant.id), data: { count: list.length, ...evidence(state, grid, kind, worst.index), ...(kind === 'light-low' ? commonShade(grid, list.map((x) => x.index), roomLight) : {}) } }
  })
}

/** Lo que recibe la planta más afectada frente a lo que pide su especie. */
function evidence(state: EcoState, grid: Grid, factor: StressFactor, index: number): Diagnosis['data'] {
  const g = grid.plants[index]!
  const p = state.plants[g.id]!
  const around = surroundings(state, grid, g)
  const against = (value: number, t: Tolerance, side: 1 | 2) => ({ value, need: t[side] })
  switch (factor) {
    case 'light-low': return against(p.lightAverage, g.spec.light, 1)
    case 'light-high': return against(p.lightAverage, g.spec.light, 2)
    case 'drought': return against(around.soil, g.spec.soilMoisture, 1)
    case 'waterlogging': return against(around.soil, g.spec.soilMoisture, 2)
    case 'dry-air': return against(around.humidity, g.spec.airHumidity, 1)
    case 'humid-air': return against(around.humidity, g.spec.airHumidity, 2)
    case 'cold': return against(around.temperature, g.spec.temperature, 1)
    case 'heat': return against(around.temperature, g.spec.temperature, 2)
    case 'nutrients': return { value: rootFertility(state, grid, g), need: 1 }
    case 'crowding': return { value: grid.scratch.crowding[index]!, need: 0 }
  }
}

type ShadeCause = { cause: 'plants' | 'objects' | 'room'; shader?: string }

/** La causa que comparten más plantas; a igualdad, la de la más afectada. */
function commonShade(grid: Grid, indices: readonly number[], roomLight: number): ShadeCause {
  const causes = indices.map((i) => shadeCause(grid, i, roomLight))
  const votes = (cause: ShadeCause['cause']) => causes.filter((c) => c.cause === cause).length
  return causes.reduce((best, c) => (votes(c.cause) > votes(best.cause) ? c : best))
}

/** Quién quita la luz: la sala, si no llegaría ni sin sombra; si no, otras plantas o una roca o madera. */
function shadeCause(grid: Grid, index: number, roomLight: number): ShadeCause {
  const { radius, top, extinction, shade } = grid.scratch
  let depth = 0, strongest = 0
  let shader: string | undefined
  for (let k = 0; k < grid.pairA.length; k++) {
    const a = grid.pairA[k]!, b = grid.pairB[k]!
    if (a !== index && b !== index) continue
    const other = a === index ? b : a
    const cast = extinction[other]! * overlapFraction(radius[index]!, radius[other]!, grid.pairDistance[k]!) * clamp01(0.5 + (top[other]! - top[index]!) / SHADE_HEIGHT_RANGE)
    depth += cast
    if (cast > strongest) {
      strongest = cast
      shader = grid.plants[other]!.id
    }
  }
  if (roomLight < grid.plants[index]!.spec.light[1]) return { cause: 'room' }
  const throughPlants = Math.exp(-depth)
  return throughPlants <= shade[index]! / throughPlants && shader ? { cause: 'plants', shader } : { cause: 'objects' }
}

/** Muestras tomadas desde la última vez que se fijó a mano: un salto forzado no es una tendencia. */
function samplesSinceAdjustment(state: EcoState, metric: AdjustableMetric): number {
  const last = state.events.findLast((e) => e.kind === 'adjustment' && e.data.metric === metric)
  if (!last) return Infinity
  const newest = Math.floor(state.minutes / HISTORY_INTERVAL) * HISTORY_INTERVAL
  // La muestra del mismo instante es anterior al cambio.
  return Math.max(0, Math.ceil((newest - last.minutes) / HISTORY_INTERVAL) - 1)
}

function drying(state: EcoState, grid: Grid, previous: Previous): Finding | null {
  const { soil } = state.history
  const past = soil.at(-1 - DRYING.window)
  const now = soil.at(-1)
  if (past == null || now == null || samplesSinceAdjustment(state, 'soil') < DRYING.window) return null
  const alive = grid.plants.filter((g) => state.plants[g.id]?.alive)
  if (!alive.length) return null
  const neediest = alive.reduce((a, b) => (b.spec.soilMoisture[1] > a.spec.soilMoisture[1] ? b : a))
  // El dato de ahora mismo cuenta: tras regar, la tendencia de ayer ya no vale.
  const value = Math.max(now, meanSaturation(state, grid))
  const perDay = ((past - value) * 24) / DRYING.window
  const active = previous.has('soil-drying')
  if (perDay < (active ? DRYING.leave : DRYING.enter)) return null
  const days = Math.max(0, value - neediest.spec.soilMoisture[1]) / perDay
  if (days > (active ? DRYING.daysLeave : DRYING.days)) return null
  const ids = alive.filter((g) => g.spec.id === neediest.spec.id).map((g) => g.id)
  return { kind: 'soil-drying', severity: 'notice', plants: ids, data: { value, perDay, days, species: neediest.spec.id } }
}

function impoverishing(state: EcoState, previous: Previous): Finding | null {
  const { nutrients } = state.history
  const window = Math.min(IMPOVERISHING.window, nutrients.length - 1, samplesSinceAdjustment(state, 'nutrients'))
  if (window < IMPOVERISHING.minimum) return null
  const value = nutrients.at(-1)!
  const perDay = ((nutrients.at(-1 - window)! - value) * 24) / window
  if (perDay <= IMPOVERISHING.perDay) return null
  const days = Math.max(0, value - IMPOVERISHING.scarce) / perDay
  if (days > (previous.has('nutrients-falling') ? IMPOVERISHING.daysLeave : IMPOVERISHING.days)) return null
  return { kind: 'nutrients-falling', severity: 'notice', plants: [], data: { value, perDay, days } }
}

/** El agua libre rebasa la capa de drenaje y empieza a encharcar las raíces. */
function flooded(state: EcoState, grid: Grid, previous: Previous): Finding | null {
  const excess = state.drainageWater - grid.drainageCapacity
  if (excess <= (previous.has('waterlogged-base') ? FLOOD_LEAVE : FLOOD_MARGIN)) return null
  const severity = meanSaturation(state, grid) > 1 ? 'warning' : 'notice'
  return { kind: 'waterlogged-base', severity, plants: [], data: { excess, capacity: grid.drainageCapacity } }
}

/**
 * El grupo que más ha menguado en las últimas 24 h: de noche o al amanecer cualquiera va a menos, y eso no es un
 * problema. La causa sí es la de ahora, medida en las celdas donde vive.
 */
function declining(state: EcoState, grid: Grid, previous: Previous): Finding | null {
  const threshold = previous.has('fauna-declining') ? FAUNA_DECLINE.leave : FAUNA_DECLINE.enter
  const day = MINUTES_PER_DAY / HISTORY_INTERVAL
  const worst = FAUNA_IDS.flatMap((fauna) => {
    const count = faunaCount(state, fauna)
    const past = state.history[fauna].at(-1 - day) ?? 0
    return count > 0 && past > 0 ? [{ fauna, count, perDay: 1 - count / past }] : []
  }).filter((f) => f.perDay > threshold).sort((a, b) => b.perDay - a.perDay)[0]
  if (!worst) return null
  const { cause, value } = faunaLimit(state, grid, worst.fauna)
  // Quedarse sin comida tras multiplicarse es el ajuste normal de una población, no un problema.
  return { kind: 'fauna-declining', severity: cause === 'food' ? 'info' : 'notice', plants: [], data: { ...worst, cause, value } }
}

function fungi(state: EcoState, grid: Grid, previous: Previous): Finding | null {
  const { cells } = state
  let count = 0, soil = 0, organic = 0
  for (const c of grid.active) {
    if (cells.fungi[c]! <= FRUITING_BIOMASS) continue
    count++
    soil += saturation(cells.soilWater[c]!, grid.capacity[c]!)
    organic += cells.organic[c]! / grid.cellArea
  }
  const share = count / Math.max(1, grid.active.length)
  if (count === 0 || share < (previous.has('fungi-favourable') ? FUNGI_SHARE.leave : FUNGI_SHARE.enter)) return null
  return { kind: 'fungi-favourable', severity: 'info', plants: [], data: { share, bodies: state.fungi.length, soil: soil / count, organic: organic / count } }
}

function decomposing(state: EcoState): Finding | null {
  const dead = Object.values(state.plants).filter((p) => !p.alive && p.size >= REMAINS_SIZE)
  return dead.length ? { kind: 'decomposing', severity: 'info', plants: dead.map((p) => p.id), data: { count: dead.length } } : null
}
