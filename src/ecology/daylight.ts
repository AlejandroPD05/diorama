import { clamp01 } from '@/core/math'
import type { EnvironmentSettings } from '@/domain/types'
import { MINUTES_PER_DAY } from './types'

const SOLAR_NOON = 13 * 60

/** Altura solar normalizada: 1 a mediodía, 0 en orto y ocaso, negativa de noche (hasta -1). */
export function sunElevation(minutes: number, photoperiod: number): number {
  if (photoperiod <= 0) return -1
  const m = ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY
  let fromNoon = m - SOLAR_NOON
  if (fromNoon > MINUTES_PER_DAY / 2) fromNoon -= MINUTES_PER_DAY
  if (fromNoon < -MINUTES_PER_DAY / 2) fromNoon += MINUTES_PER_DAY
  const half = Math.max(1, (photoperiod * 60) / 2)
  const a = Math.abs(fromNoon)
  if (a <= half) return Math.cos((a / half) * (Math.PI / 2))
  return -Math.sin(((a - half) / Math.max(1, MINUTES_PER_DAY / 2 - half)) * (Math.PI / 2))
}

/** Luz incidente sobre el recipiente (0–1.5). */
export function daylightAt(minutes: number, env: EnvironmentSettings): number {
  return env.lightIntensity * Math.pow(clamp01(sunElevation(minutes, env.photoperiod)), 0.8)
}
