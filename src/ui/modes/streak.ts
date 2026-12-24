import type { balanceBreaker } from '@/ecology'
import { BALANCE_MILESTONES } from '@/ecology/params'

type Cause = NonNullable<ReturnType<typeof balanceBreaker>>

/** Lo que rompe el equilibrio, para completar una frase. */
export const CAUSE_NAME: Record<Cause, string> = {
  empty: 'no hay ninguna planta viva', health: 'la salud media es baja',
  'light-low': 'falta luz', 'light-high': 'sobra luz', drought: 'falta agua', waterlogging: 'las raíces están encharcadas', 'dry-air': 'el aire está seco',
  cold: 'hace frío', heat: 'hace calor', nutrients: 'el sustrato está empobrecido', crowding: 'las plantas se estorban', 'humid-air': 'el aire está demasiado húmedo',
  'soil-drying': 'el sustrato se seca', 'nutrients-falling': 'los nutrientes disminuyen', 'waterlogged-base': 'sobra agua en el fondo',
  'fungi-favourable': 'proliferan los hongos', decomposing: 'hay plantas muertas', 'fauna-declining': 'mengua la fauna del suelo',
}

export const causeName = (cause: unknown): string | null => (typeof cause === 'string' && Object.hasOwn(CAUSE_NAME, cause) ? CAUSE_NAME[cause as Cause] : null)

export function streakLabel(hours: number): string {
  if (hours < 24) return hours === 0 ? 'Empezando' : hours === 1 ? '1 hora' : `${hours} horas`
  const days = Math.floor(hours / 24)
  return days === 1 ? '1 día' : `${days} días`
}

export const nextMilestone = (hours: number): number | null => BALANCE_MILESTONES.find((d) => d * 24 > hours) ?? null
