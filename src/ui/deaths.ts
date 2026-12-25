import { SPECIES } from '@/domain/species'
import type { EnvironmentSettings } from '@/domain/types'
import { dailyMeanLight } from '@/ecology'
import type { EcoEvent, EcoSummary, PlantState, StressFactor } from '@/ecology/types'
import { dayNumber, percent } from './format'
import { exceeds, lacks } from './vegetation'

const listing = new Intl.ListFormat('es-ES', { type: 'conjunction' })

/** De qué murió, para completar «murió por…». */
const DEATH_CAUSE: Record<StressFactor, string> = {
  'light-low': 'falta de luz', 'light-high': 'exceso de luz', drought: 'falta de agua', waterlogging: 'exceso de agua', 'dry-air': 'el aire seco', 'humid-air': 'el aire demasiado húmedo',
  cold: 'el frío', heat: 'el calor', nutrients: 'falta de nutrientes', crowding: 'falta de espacio',
}

export interface Deaths {
  count: number
  /** Primer y último día. El primero falta si el registro ya no guarda todas las muertes. */
  first: number | null
  last: number
  /** Lo que más plantas ha matado: varias causas si empatan. */
  factors: StressFactor[]
  /** No hubo otras causas. */
  only: boolean
}

/** Reúne cómo murieron las plantas de un terrario sin vida. Null si el registro ya no guarda ninguna de esas muertes. */
export function readDeaths(events: readonly EcoEvent[], plants: readonly PlantState[]): Deaths | null {
  // Una planta sustituida conserva su id: cuenta su última muerte.
  const deaths = plants.map((p) => events.findLast((e) => e.kind === 'death' && e.elementId === p.id)).filter((e) => e !== undefined)
  if (!deaths.length) return null
  const days = deaths.map((e) => dayNumber(e.minutes))
  const tally = new Map<StressFactor, number>()
  for (const { data } of deaths) {
    const factor = data.factor as StressFactor
    if (Object.hasOwn(DEATH_CAUSE, factor)) tally.set(factor, (tally.get(factor) ?? 0) + 1)
  }
  const votes = Math.max(0, ...tally.values())
  const factors = [...tally].filter(([, n]) => n === votes).map(([f]) => f)
  return { count: plants.length, first: deaths.length === plants.length ? Math.min(...days) : null, last: Math.max(...days), factors, only: votes * factors.length === plants.length }
}

/** «Las 2 plantas murieron entre el día 17 y el 19 por falta de agua.» */
export function describeDeaths({ count, first, last, factors, only }: Deaths): string {
  const why = factors.length ? `${only ? '' : ', sobre todo'} por ${listing.format(factors.map((f) => DEATH_CAUSE[f]))}` : ''
  if (count === 1) return `La planta murió el día ${last}${why}.`
  if (first === null) return `Las ${count} plantas han muerto, la última el día ${last}${why}.`
  return `Las ${count} plantas murieron ${first === last ? `el día ${last}` : `entre el día ${first} y el ${last}`}${why}.`
}

export const describeSoil = (saturation: number): string => `El suelo está al ${percent(saturation)}.`

/** Qué hay que corregir antes de replantar para que no vuelva a pasar; null si las condiciones ya valen. */
export function beforeReplanting(plants: readonly PlantState[], factors: readonly StressFactor[], summary: EcoSummary, env: EnvironmentSettings): string | null {
  const species = [...new Set(plants.map((p) => p.species))].map((id) => SPECIES[id])
  const light = dailyMeanLight(env)
  const { soilMoisture, airHumidity, surplusWater } = summary
  const killed = (f: StressFactor) => factors.includes(f)
  const soaked = species.some((s) => exceeds(soilMoisture, s.soilMoisture))
  // Se retira lo que hay bajo el drenaje; lo que empapa la tierra solo se va por la tapa.
  const drains = surplusWater * 1000 >= 1
  const remedies = [
    species.some((s) => lacks(soilMoisture, s.soilMoisture)) && 'riega',
    soaked && (drains ? 'retira el agua que sobra' : 'abre la tapa hasta que se seque el suelo'),
    // Lo demás, solo si fue lo que las mató.
    killed('heat') && species.some((s) => exceeds(env.roomTemperature, s.temperature)) && 'baja la temperatura',
    killed('cold') && species.some((s) => lacks(env.roomTemperature, s.temperature)) && 'sube la temperatura',
    killed('dry-air') && species.some((s) => lacks(airHumidity, s.airHumidity)) && 'cierra más la tapa',
    killed('humid-air') && (!soaked || drains) && species.some((s) => exceeds(airHumidity, s.airHumidity)) && 'abre la tapa',
    killed('light-low') && species.some((s) => lacks(light, s.light)) && 'da más luz',
    killed('light-high') && species.some((s) => exceeds(light, s.light)) && 'da menos luz',
  ].filter((r) => r !== false)
  if (!remedies.length) return null
  return `Antes de replantar, ${remedies.join(' y ')}: si no, ${plants.length === 1 ? 'le' : 'les'} pasará lo mismo.`
}
