import type { SkipReport } from '@/state/skip'
import { dayNumber, percent, STRESS_LABEL } from './format'
import { CAUSE_NAME } from './modes/streak'
import { speciesName } from './names'

const listing = new Intl.ListFormat('es-ES', { type: 'conjunction' })
const plants = (n: number) => `${n} ${n === 1 ? 'planta' : 'plantas'}`
/** Puntos de humedad por debajo de los cuales el suelo sigue como estaba. */
const STEADY = 2

function soilText(soil: SkipReport['soil']): string | null {
  if (!soil) return null
  const [before, after] = [Math.round(soil.before * 100), Math.round(soil.after * 100)]
  if (Math.abs(after - before) <= STEADY) return `El suelo sigue al ${percent(soil.after)}.`
  return `El suelo ${after < before ? 'baja' : 'sube'} del ${before} al ${percent(soil.after)}.`
}

function deathsText(deaths: SkipReport['deaths']): string | null {
  if (!deaths.length) return null
  const names = [...new Set(deaths.map((id) => speciesName(id)?.toLowerCase()).filter((n) => n !== undefined))]
  return `${deaths.length === 1 ? 'ha muerto' : 'han muerto'} ${plants(deaths.length)}${names.length ? ` (${listing.format(names)})` : ''}`
}

/** Cuenta en dos o tres frases lo que ha pasado durante un salto. */
export function describeSkip({ from, to, soil, leafy, fungi, deaths, reached, worst, stop }: SkipReport): string {
  const [start, end] = [dayNumber(from), dayNumber(to)]
  const dead = deathsText(deaths)
  const mark = reached === null ? null : `${reached} días en equilibrio: tu terrario se vale solo.`
  if (stop) {
    const reason = [stop.cause && CAUSE_NAME[stop.cause], dead].filter((t) => t !== null)
    return [`Me he parado el día ${end}: ${reason.join(' y ')}.`, soilText(soil), mark].filter((t) => t !== null).join(' ')
  }
  const news = [leafy ? `hojas nuevas en ${plants(leafy)}` : null, fungi ? 'han salido setas' : null, dead].filter((t) => t !== null)
  return [
    `${start === end ? `El día ${end}` : `Del día ${start} al ${end}`}: ${news.length ? news.join(', ') : 'sin novedades'}.`,
    worst && `${speciesName(worst.species) ?? 'Una planta'} empeora: ${STRESS_LABEL[worst.factor]}.`, soilText(soil), mark,
  ].filter((t) => t !== null).join(' ')
}
