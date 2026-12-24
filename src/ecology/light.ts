import { clamp01, smoothstep } from '@/core/math'
import type { EnvironmentSettings } from '@/domain/types'
import { daylightAt } from './daylight'
import { discCoverage, type Grid } from './grid'
import { GLASS_TRANSMISSION, LIGHT_AVERAGE_HOURS, LIGHT_REFERENCE_HOURS, MAX_SPREAD, relaxation, SHADE_HEIGHT_RANGE, WILTED_OPACITY } from './params'
import { type EcoState, MINUTES_PER_DAY } from './types'

/** Fracción del disco i cubierta por el disco j (aproximación suave del área de intersección). */
export function overlapFraction(radiusI: number, radiusJ: number, distance: number): number {
  const depth = radiusI + radiusJ - distance
  if (depth <= 0 || radiusI <= 0 || radiusJ <= 0) return 0
  const t = Math.min(1, depth / (2 * Math.min(radiusI, radiusJ)))
  return t * t * (3 - 2 * t) * Math.min(1, (radiusJ * radiusJ) / (radiusI * radiusI))
}

/**
 * Sombra y competencia a partir del tamaño y la salud actuales. Escribe `cells.light`, `cells.cover`,
 * `state.daylight` y las matrices scratch de plantas. Es derivación pura: no avanza el tiempo.
 */
export function updateLight(state: EcoState, grid: Grid, env: EnvironmentSettings): void {
  const { cells } = state
  const { scratch, plants, cellSize, cellArea } = grid
  const { top, radius, extinction, shade, crowding, canopyLight, opticalDepth } = scratch
  // `daylightAt` da un destello a mediodía con fotoperiodo 0: sin horas de luz no hay luz.
  state.daylight = env.photoperiod > 0 ? daylightAt(state.minutes, env) : 0
  const incoming = state.daylight * GLASS_TRANSMISSION
  opticalDepth.fill(0)
  for (const c of grid.active) cells.cover[c] = 0

  for (let i = 0; i < plants.length; i++) {
    const g = plants[i]
    const p = state.plants[g.id]
    shade[i] = 0
    crowding[i] = 0
    if (!p) {
      top[i] = g.baseY
      radius[i] = 0
      extinction[i] = 0
      continue
    }
    top[i] = g.baseY + g.spec.maxHeight * g.scale * p.size
    radius[i] = g.spec.maxRadius * g.scale * p.size + Math.min(p.spread, MAX_SPREAD * g.scale)
    // Beer-Lambert: la densidad de copa fija la profundidad óptica de una planta sana a tamaño 1.
    const vigor = p.alive ? WILTED_OPACITY + (1 - WILTED_OPACITY) * p.health : WILTED_OPACITY
    extinction[i] = -Math.log(1 - g.spec.canopyDensity) * p.size * vigor
    for (let k = g.canopyFrom; k < g.canopyTo; k++) {
      const cover = discCoverage(radius[i], grid.canopyDistance[k], cellSize, cellArea)
      if (cover === 0) continue
      const c = grid.canopyCell[k]
      opticalDepth[c] += extinction[i] * cover
      cells.cover[c] += cover
    }
  }

  for (let k = 0; k < grid.pairA.length; k++) {
    const a = grid.pairA[k]
    const b = grid.pairB[k]
    const d = grid.pairDistance[k]
    if (d >= radius[a] + radius[b]) continue
    const onA = overlapFraction(radius[a], radius[b], d)
    const onB = overlapFraction(radius[b], radius[a], d)
    const difference = (top[b] - top[a]) / SHADE_HEIGHT_RANGE
    shade[a] += extinction[b] * onA * clamp01(0.5 + difference)
    shade[b] += extinction[a] * onB * clamp01(0.5 - difference)
    // Dos portes muy distintos ocupan estratos diferentes y se estorban menos.
    const heightA = top[a] - plants[a].baseY
    const heightB = top[b] - plants[b].baseY
    const strata = 0.25 + 0.75 * (Math.min(heightA, heightB) / Math.max(heightA, heightB, 1e-6))
    crowding[a] += onA * strata
    crowding[b] += onB * strata
  }

  for (let i = 0; i < plants.length; i++) shade[i] = Math.exp(-shade[i])
  for (const s of grid.shades) {
    const covered = overlapFraction(radius[s.plant], s.radius, s.distance)
    if (covered > 0) shade[s.plant] *= 1 - s.opacity * covered * smoothstep(0, SHADE_HEIGHT_RANGE, s.top - top[s.plant])
  }
  for (let i = 0; i < plants.length; i++) canopyLight[i] = incoming * shade[i]
  for (const c of grid.active) cells.light[c] = incoming * Math.exp(-opticalDepth[c]) * grid.objectTransmission[c]
}

const AVERAGE_STEP = relaxation(LIGHT_AVERAGE_HOURS)
const DAY_SCALE = 24 / LIGHT_REFERENCE_HOURS

export function updateLightAverages(state: EcoState, grid: Grid): void {
  for (let i = 0; i < grid.plants.length; i++) {
    const p = state.plants[grid.plants[i].id]
    if (p?.alive) p.lightAverage += (grid.scratch.canopyLight[i] * DAY_SCALE - p.lightAverage) * AVERAGE_STEP
  }
}

/** Media diaria de la luz exterior, en la misma escala que PlantState.lightAverage. */
export function dailyMeanLight(env: EnvironmentSettings): number {
  const samples = 48
  let sum = 0
  for (let i = 0; i < samples; i++) sum += daylightAt(((i + 0.5) / samples) * MINUTES_PER_DAY, env)
  return (sum / samples) * GLASS_TRANSMISSION * DAY_SCALE
}

/** Da a plantas recién llegadas la luz media que les toca por su posición. */
export function settleLight(state: EcoState, grid: Grid, env: EnvironmentSettings, indices: readonly number[]): void {
  updateLight(state, grid, env)
  const mean = dailyMeanLight(env)
  for (const i of indices) state.plants[grid.plants[i].id].lightAverage = mean * grid.scratch.shade[i]
}
