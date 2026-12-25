import { create } from 'zustand'
import type { PlantSpeciesId } from '@/domain/types'
import type { DiagnosisKind, EcoEvent, EcoState, StressFactor } from '@/ecology/types'

/** Por qué se ha detenido un salto: muere una planta o aparece un problema grave que no estaba. */
export interface SkipStop {
  cause: DiagnosisKind | null
  /** Planta afectada, para ir a verla. */
  plant: string | null
}

export interface SkipReport {
  /** Minutos simulados entre los que ha corrido. */
  from: number
  to: number
  /** Humedad media del sustrato antes y después; null si no hay sustrato. */
  soil: { before: number; after: number } | null
  /** Plantas distintas con hojas nuevas. */
  leafy: number
  fungi: boolean
  /** Especies de las que han muerto, una por planta. */
  deaths: PlantSpeciesId[]
  /** Mayor marca de equilibrio alcanzada y no perdida (días). */
  reached: number | null
  /** De las que siguen vivas, la planta que más ha empeorado y por qué. */
  worst: { species: PlantSpeciesId; factor: StressFactor } | null
  stop: SkipStop | null
  /** Lo que faltaba por avanzar cuando se detuvo (min). */
  remaining: number
  /** El reloj corría antes de detenerse. */
  running: boolean
}

/** Lo apuntado durante el salto. El registro de sucesos es limitado y en un salto largo se vacía por detrás: no basta con mirarlo al final. */
interface Trip {
  from: number
  soil: number | null
  /** Primer suceso aún sin apuntar. */
  next: number
  /** Problemas graves de los que el usuario ya está avisado. */
  known: ReadonlySet<DiagnosisKind>
  /** Al seguir después de una muerte, las siguientes ya no lo detienen, salvo la última. */
  heedDeaths: boolean
  leafy: Set<string | undefined>
  fungi: boolean
  deaths: PlantSpeciesId[]
  reached: number | null
  /** El peor momento de cada planta que ha empeorado. */
  worst: Map<string, EcoEvent>
}

interface SkipState {
  /** Minuto simulado al que se avanza; null si no hay ningún salto en marcha. */
  target: number | null
  report: SkipReport | null
  dismiss(): void
}

export const useSkip = create<SkipState>()((set) => ({ target: null, report: null, dismiss: () => set({ report: null }) }))

let trip: Trip | null = null
export const isSkipping = () => trip !== null

/** Empieza a apuntar. Con un salto ya en marcha solo aleja la meta. */
export function beginSkip(eco: EcoState, soil: number | null, target: number, heedDeaths = true): void {
  if (trip) return useSkip.setState({ target })
  trip = {
    from: eco.minutes, soil, next: eco.nextEventId, heedDeaths,
    known: new Set(eco.diagnoses.filter((d) => d.severity === 'critical').map((d) => d.kind)),
    leafy: new Set(), fungi: false, deaths: [], reached: null, worst: new Map(),
  }
  useSkip.setState({ target, report: null })
}

/** Apunta lo ocurrido desde la última vez y dice si hay motivo para detenerse. */
export function followSkip(eco: EcoState): SkipStop | null {
  if (!trip) return null
  let stop: SkipStop | null = null
  const first = eco.events.findIndex((e) => e.id >= trip!.next)
  for (const e of first < 0 ? [] : eco.events.slice(first)) {
    if (e.kind === 'new-leaf') trip.leafy.add(e.elementId)
    else if (e.kind === 'fungi') trip.fungi = true
    // Una marca que se pierde antes de llegar ya no es una buena noticia.
    else if (e.kind === 'balance') trip.reached = e.data.stage === 'reached' ? Number(e.data.days) : null
    else if (e.kind === 'deterioration' && e.data.factor !== 'none') {
      const id = e.elementId ?? ''
      if (!trip.worst.has(id) || Number(e.data.health) < Number(trip.worst.get(id)!.data.health)) trip.worst.set(id, e)
    } else if (e.kind === 'death') {
      trip.deaths.push(e.data.species as PlantSpeciesId)
      if (trip.heedDeaths || !Object.values(eco.plants).some((p) => p.alive)) stop ??= { cause: e.data.factor === 'none' ? null : (e.data.factor as StressFactor), plant: e.elementId ?? null }
    }
  }
  trip.next = eco.nextEventId
  if (stop) return stop
  const grave = eco.diagnoses.find((d) => d.severity === 'critical' && !trip!.known.has(d.kind))
  return grave ? { cause: grave.kind, plant: grave.plants[0] ?? null } : null
}

/** Cierra el salto y publica lo que ha pasado. */
export function endSkip(eco: EcoState, soil: number | null, stop: SkipStop | null, remaining: number, running: boolean): void {
  if (!trip) return
  const { from, soil: before, leafy, fungi, deaths, reached } = trip
  // De las que han muerto ya se habla aparte.
  const worst = [...trip.worst].filter(([id]) => eco.plants[id]?.alive).map(([, e]) => e).sort((a, b) => Number(a.data.health) - Number(b.data.health))[0]
  trip = null
  useSkip.setState({
    target: null,
    report: {
      from, to: eco.minutes, soil: before === null || soil === null ? null : { before, after: soil },
      leafy: leafy.size, fungi, deaths, reached, stop, remaining, running,
      worst: worst ? { species: worst.data.species as PlantSpeciesId, factor: worst.data.factor as StressFactor } : null,
    },
  })
}

/** Lo olvida todo: el terrario es otro o el tiempo ha dejado de correr. */
export function clearSkip(): void {
  trip = null
  useSkip.setState({ target: null, report: null })
}
