import type { EcoEvent, EcoEventKind, FaunaCause, PlantState, StressFactor } from '@/ecology/types'
import { celsius, count, decimal, healthLabel, milliliters, percent, STRESS_LABEL } from '../format'
import { FAUNA_CAUSE, faunaName } from '../fauna'
import { causeName } from '../modes/streak'
import { speciesName } from '../names'

export const EVENT_FILTERS = [
  { id: 'watering', label: 'Riegos', kinds: ['watering'] },
  { id: 'leaves', label: 'Hojas nuevas', kinds: ['new-leaf'] },
  { id: 'pruning', label: 'Podas', kinds: ['pruning'] },
  { id: 'deterioration', label: 'Deterioro', kinds: ['deterioration', 'death'] },
  { id: 'fungi', label: 'Hongos', kinds: ['fungi'] },
  { id: 'fauna', label: 'Fauna', kinds: ['fauna'] },
  { id: 'environment', label: 'Ambiente', kinds: ['environment', 'condensation', 'adjustment'] },
  { id: 'decomposition', label: 'Descomposición', kinds: ['decomposition'] },
  { id: 'balance', label: 'Equilibrio', kinds: ['balance'] },
] as const satisfies { id: string; label: string; kinds: EcoEventKind[] }[]
export type EventFilter = (typeof EVENT_FILTERS)[number]['id']

export const matches = (e: EcoEvent, filter: EventFilter | null): boolean =>
  filter === null || (EVENT_FILTERS.find((f) => f.id === filter)!.kinds as readonly EcoEventKind[]).includes(e.kind)

const ENVIRONMENT: Record<string, { low: string; high: string; normal: string; format: (v: number) => string }> = {
  humidity: { low: 'El aire se ha secado', high: 'El aire está casi saturado', normal: 'La humedad del aire vuelve a la normalidad', format: percent },
  temperature: { low: 'Hace frío dentro del recipiente', high: 'Hace calor dentro del recipiente', normal: 'La temperatura vuelve a la normalidad', format: celsius },
  soil: { low: 'El sustrato se ha secado', high: 'El sustrato está encharcado', normal: 'La humedad del sustrato vuelve a la normalidad', format: percent },
}

/** Qué ocurrió y por qué, con las cifras que guardó el motor. */
export function describeEvent(e: EcoEvent, plants: readonly PlantState[]): { title: string; detail: string } {
  const n = (key: string) => Number(e.data[key])
  // Los sucesos de archivos antiguos no llevan la especie: se busca en la planta, si sigue ahí.
  const plant = speciesName(e.data.species) ?? speciesName(plants.find((p) => p.id === e.elementId)?.species) ?? 'Una planta'
  const factor = e.data.factor
  const cause = typeof factor === 'string' && Object.hasOwn(STRESS_LABEL, factor) ? STRESS_LABEL[factor as StressFactor] : null
  switch (e.kind) {
    case 'watering':
      return { title: `Riego de ${milliliters(n('liters') * 1000)}`, detail: `El sustrato queda al ${percent(n('soilMoisture'))}.` }
    case 'fungi':
      return { title: 'Ha salido una seta', detail: `Suelo al ${percent(n('soilMoisture'))} de humedad y con materia orgánica. Hay ${n('count')} en total.` }
    case 'new-leaf':
      return { title: `${plant}: hoja nueva`, detail: `Va por ${n('leaves')} y está al ${percent(n('size'))} de su tamaño.` }
    case 'pruning':
      return { title: `${plant}: poda`, detail: `Pasa del ${percent(n('before'))} al ${percent(n('after'))} de su tamaño. Lo cortado abona el suelo.` }
    case 'deterioration':
      return { title: `${plant}: empeora`, detail: `Salud ${healthLabel(n('health')).toLowerCase()}, ${percent(n('health'))}${cause ? `: ${cause}` : ''}.` }
    case 'death':
      return { title: `${plant}: muere`, detail: `A los ${Math.round(n('ageDays'))} días${cause ? `: ${cause}` : ''}.` }
    case 'decomposition':
      return e.data.stage === 'remains'
        ? { title: `${plant}: solo quedan restos`, detail: `Ha pasado al suelo en ${Math.round(n('daysDead'))} días.` }
        : { title: `${plant}: se descompone`, detail: `Lleva ${Math.round(n('daysDead'))} días muerta y alimenta el suelo.` }
    case 'condensation':
      return { title: 'Se empaña el cristal', detail: `El vidrio está a ${celsius(n('glassTemperature'))} y el aire condensa por debajo de ${celsius(n('dewPoint'))}.` }
    case 'adjustment':
      return e.data.metric === 'nutrients'
        ? { title: 'Nutrientes fijados a mano', detail: `Quedan al ${percent(n('value'))}.` }
        : { title: 'Humedad del sustrato fijada a mano', detail: `Queda al ${percent(n('value'))}.` }
    case 'fauna': {
      const name = faunaName(e.data.fauna)
      if (e.data.stage === 'introduced') return { title: `${name}: suelta`, detail: `${count(n('count'))} individuos repartidos por el suelo.` }
      if (e.data.stage === 'settled') return { title: `${name}: población asentada`, detail: `Se reproducen aquí: ya son unos ${count(n('count'))}.` }
      const why = Object.hasOwn(FAUNA_CAUSE, String(e.data.cause)) ? FAUNA_CAUSE[e.data.cause as FaunaCause].reason : null
      return { title: `${name}: no queda ninguna`, detail: why ? `Lo que más les ha faltado: ${why}.` : 'Las condiciones no les iban.' }
    }
    case 'balance': {
      const days = Math.floor(n('days'))
      if (e.data.stage === 'reached') return { title: `${days} días en equilibrio`, detail: 'Plantas sanas y ningún problema importante en todo ese tiempo.' }
      return { title: 'Se rompe el equilibrio', detail: `Tras ${days} días: ${causeName(e.data.cause) ?? 'cambian las condiciones'}.` }
    }
    case 'environment': {
      if (e.data.metric === 'fertilizer') return { title: 'Abono', detail: `La fertilidad queda al ${percent(n('value'))}.` }
      if (e.data.metric === 'drained') return { title: `Se retiran ${milliliters(n('value') * 1000)} de agua`, detail: 'Era lo que sobraba en el fondo.' }
      const text = ENVIRONMENT[String(e.data.metric)]
      const level = e.data.level === 'low' || e.data.level === 'high' ? e.data.level : 'normal'
      if (!text) return { title: 'Cambio ambiental', detail: decimal(n('value')) }
      return { title: text[level], detail: `Medido: ${text.format(n('value'))}. Umbral: ${text.format(n('threshold'))}.` }
    }
  }
}
