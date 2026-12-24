import { MINUTES_PER_DAY, type StressFactor } from '@/ecology/types'

const number = (digits: number) => new Intl.NumberFormat('es-ES', { minimumFractionDigits: digits, maximumFractionDigits: digits })
const n0 = number(0)
const n1 = number(1)
const n2 = number(2)

export const percent = (v: number) => `${n0.format(v * 100)}\u00a0%`
export const celsius = (v: number) => `${n1.format(v)}\u00a0°C`
export const count = (v: number) => n0.format(v)
export const decimal = (v: number) => n2.format(v)
export const hours = (v: number) => `${n1.format(v)}\u00a0h`
export const centimetres = (v: number) => `${n1.format(v)}\u00a0cm`
export const milliliters = (v: number) => `${n0.format(v)}\u00a0ml`
export const liters = (v: number) => (v < 1 ? milliliters(v * 1000) : `${n1.format(v)}\u00a0l`)

export function clockTime(minutes: number) {
  const m = Math.floor(minutes % MINUTES_PER_DAY)
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
export const dayNumber = (minutes: number) => Math.floor(minutes / MINUTES_PER_DAY) + 1
export const moment = (minutes: number) => `día ${dayNumber(minutes)}, ${clockTime(minutes)}`

export const STRESS_LABEL: Record<StressFactor, string> = {
  'light-low': 'le falta luz',
  'light-high': 'recibe demasiada luz',
  drought: 'le falta agua en el sustrato',
  waterlogging: 'tiene las raíces encharcadas',
  'dry-air': 'el aire está demasiado seco',
  cold: 'pasa frío',
  heat: 'pasa calor',
  nutrients: 'el sustrato está empobrecido',
  crowding: 'no tiene espacio',
  'humid-air': 'el aire está demasiado húmedo',
}

export function healthLabel(health: number) {
  if (health >= 0.8) return 'Vigorosa'
  if (health >= 0.55) return 'Aceptable'
  if (health >= 0.3) return 'Resentida'
  return 'Crítica'
}
