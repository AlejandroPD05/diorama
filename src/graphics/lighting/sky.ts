import { Color, Vector3 } from 'three'
import { clamp, clamp01, lerp, smoothstep } from '@/core/math'
import { sunElevation } from '@/ecology/daylight'
import { MINUTES_PER_DAY } from '@/ecology/types'

type RGB = readonly [number, number, number]

interface SkyKey {
  /** Altura solar normalizada (-1…1) a la que se aplica. */
  e: number
  window: RGB
  room: RGB
  floor: RGB
  ambient: RGB
  sun: RGB
  /** Intensidad de la luz direccional del sol y del cielo (hemisférica). */
  sunPower: number
  sky: number
}

/** Paleta de luz del día. El orden es ascendente en `e`. */
const KEYS: readonly SkyKey[] = [
  { e: -1, window: [0.34, 0.5, 0.92], room: [0.066, 0.086, 0.128], floor: [0.03, 0.04, 0.06], ambient: [0.125, 0.165, 0.245], sun: [1, 0.5, 0.25], sunPower: 0, sky: 2.7 },
  { e: -0.3, window: [0.36, 0.52, 0.92], room: [0.07, 0.092, 0.135], floor: [0.032, 0.042, 0.062], ambient: [0.135, 0.175, 0.255], sun: [1, 0.48, 0.24], sunPower: 0, sky: 2.4 },
  // Entre la luna y el sol hay dos claves para que el alba no pase nunca por un momento más oscuro que la medianoche.
  { e: -0.13, window: [0.7, 0.68, 1], room: [0.125, 0.128, 0.165], floor: [0.055, 0.055, 0.068], ambient: [0.2, 0.205, 0.275], sun: [1, 0.44, 0.2], sunPower: 0.45, sky: 2.4 },
  { e: -0.05, window: [1.75, 1.3, 1.15], room: [0.29, 0.235, 0.215], floor: [0.105, 0.08, 0.072], ambient: [0.31, 0.265, 0.265], sun: [1, 0.47, 0.23], sunPower: 1.6, sky: 2.8 },
  { e: 0.12, window: [3.3, 2.15, 1.25], room: [0.53, 0.39, 0.27], floor: [0.17, 0.115, 0.075], ambient: [0.46, 0.35, 0.26], sun: [1, 0.62, 0.34], sunPower: 3.2, sky: 0.8 },
  { e: 0.4, window: [4.2, 3.75, 3.1], room: [0.75, 0.67, 0.55], floor: [0.25, 0.205, 0.155], ambient: [0.68, 0.62, 0.53], sun: [1, 0.86, 0.68], sunPower: 3.7, sky: 0.46 },
  { e: 1, window: [4.6, 4.5, 4.3], room: [0.87, 0.825, 0.75], floor: [0.31, 0.27, 0.215], ambient: [0.8, 0.78, 0.73], sun: [1, 0.95, 0.87], sunPower: 3.9, sky: 0.52 },
]

const MOON: RGB = [0.56, 0.71, 1]
const MOON_POWER = 2.7
const MOON_DIR = new Vector3(-0.66, 0.7, 0.05).normalize()

export interface SkySample {
  /** Dirección hacia la fuente direccional dominante. */
  direction: Vector3
  /** Color de la luz direccional (sin intensidad). */
  color: Color
  intensity: number
  hemi: number
  window: Color
  room: Color
  floor: Color
  ambient: Color
}

export const createSkySample = (): SkySample => ({
  direction: new Vector3(), color: new Color(), intensity: 0, hemi: 0,
  window: new Color(), room: new Color(), floor: new Color(), ambient: new Color(),
})

const mix = (out: Color, a: RGB, b: RGB, t: number, k = 1) =>
  out.setRGB(lerp(a[0], b[0], t) * k, lerp(a[1], b[1], t) * k, lerp(a[2], b[2], t) * k)

/** Avance del sol por el cielo: -1 en el orto, 0 a mediodía, 1 en el ocaso; satura de noche. */
export function solarPhase(minutes: number, photoperiod: number): number {
  const m = ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY
  let fromNoon = m - 13 * 60
  if (fromNoon < -MINUTES_PER_DAY / 2) fromNoon += MINUTES_PER_DAY
  return clamp(fromNoon / Math.max(1, photoperiod * 30), -1.25, 1.25)
}

export const skyElevation = sunElevation

/**
 * Evalúa la luz para una altura solar y un avance dados. `strength` es la intensidad luminosa
 * elegida (0–1.5) y `dark` el tema oscuro (0–1), que baja el tono de la sala pero no el de la ventana.
 */
export function sampleSky(out: SkySample, elevation: number, phase: number, strength: number, dark: number): SkySample {
  let i = 0
  while (i < KEYS.length - 2 && elevation > KEYS[i + 1]!.e) i++
  const a = KEYS[i]!
  const b = KEYS[i + 1]!
  const t = clamp01((elevation - a.e) / (b.e - a.e))
  // La exposición se adapta: la escena responde a la intensidad elegida, pero comprimida.
  const day = smoothstep(-0.1, 0.25, elevation)
  const gain = lerp(1, Math.pow(Math.max(0.05, strength) / 0.9, 0.6), day)
  mix(out.window, a.window, b.window, t, gain)
  mix(out.room, a.room, b.room, t, gain)
  mix(out.floor, a.floor, b.floor, t, gain)
  mix(out.ambient, a.ambient, b.ambient, t, gain)
  out.room.r *= lerp(1, 0.125, dark)
  out.room.g *= lerp(1, 0.15, dark)
  out.room.b *= lerp(1, 0.145, dark)
  out.floor.multiplyScalar(lerp(1, 0.32, dark))
  out.ambient.multiplyScalar(lerp(1, 0.86, dark))
  out.hemi = lerp(a.sky, b.sky, t) * gain

  // Azimut medido desde +z hacia +x: entra por detrás a la izquierda y sale por delante a la derecha.
  const az = lerp(-2.0, 0.42, (phase + 1) / 2)
  const alt = 0.3 + 0.62 * clamp01(elevation)
  const isSun = smoothstep(-0.12, -0.02, elevation)
  out.direction.set(Math.sin(az) * Math.cos(alt), Math.sin(alt), Math.cos(az) * Math.cos(alt))
  out.direction.lerp(MOON_DIR, 1 - isSun).normalize()
  const sunPower = lerp(a.sunPower, b.sunPower, t) * gain
  const moonPower = MOON_POWER * smoothstep(0, -0.18, elevation)
  out.intensity = sunPower + moonPower
  mix(out.color, MOON, MOON, 0)
  const s = isSun
  out.color.setRGB(
    lerp(out.color.r, lerp(a.sun[0], b.sun[0], t), s),
    lerp(out.color.g, lerp(a.sun[1], b.sun[1], t), s),
    lerp(out.color.b, lerp(a.sun[2], b.sun[2], t), s),
  )
  return out
}
