import type { FaunaId } from '@/domain/fauna'
import type { DioramaDesign, PlantSpeciesId } from '@/domain/types'

/**
 * Contrato del motor ecológico. Todo es JSON plano para poder guardarse, clonarse y enviarse
 * a un worker sin conversión. Agua en litros (1 L = 1 dm³), tiempo en minutos simulados.
 */

/** Paso fijo de integración (minutos simulados). La velocidad solo cambia cuántos pasos se dan. */
export const STEP_MINUTES = 10
export const MINUTES_PER_DAY = 1440
/** Celdas por lado de la rejilla ecológica. */
export const GRID_SIZE = 16

/** Campos por celda, longitud GRID_SIZE². Fila mayor en z, igual que Terrain. */
export interface EcoCells {
  /** 1 si el centro de la celda cae dentro del recipiente. Las celdas a 0 no se simulan. */
  active: number[]
  /** Agua en el sustrato (L por celda). */
  soilWater: number[]
  /** Capacidad de agua del sustrato (L por celda), derivada de las capas y el relieve. */
  soilCapacity: number[]
  /** Nutrientes disponibles (unidades por celda). */
  nutrients: number[]
  /** Materia orgánica muerta sin descomponer (unidades por celda). */
  organic: number[]
  /** Biomasa de hongos, 0–1. */
  fungi: number[]
  /** Temperatura local (°C). */
  temperature: number[]
  /** Luz instantánea a ras de suelo tras la sombra de copas y objetos (0–1.5). */
  light: number[]
  /** Humedad relativa local junto al suelo (0–1). */
  humidity: number[]
  /** Cobertura vegetal (fracción, puede pasar de 1 si hay solape). */
  cover: number[]
  /** Fauna del suelo (individuos por celda, con decimales: son poblaciones). */
  springtails: number[]
  isopods: number[]
}

export type StressFactor = (typeof STRESS_FACTORS)[number]

export interface PlantState {
  id: string
  species: PlantSpeciesId
  /** Tamaño ecológico, 0–1 del máximo de la especie. Manda sobre el tamaño visual. */
  size: number
  /** Vitalidad 0–1. A 0 muere. */
  health: number
  /** Turgencia 0–1: responde en horas a la falta de agua. Baja = hojas caídas. */
  hydration: number
  alive: boolean
  /** Días desde la muerte (0 si vive). La biomasa muerta pasa a materia orgánica. */
  daysDead: number
  ageDays: number
  /** Radio colonizado extra (dm), para especies que se expanden. */
  spread: number
  /** Luz media móvil de 24 h recibida por la copa. */
  lightAverage: number
  /** Crecimiento relativo del último día (fracción/día, puede ser negativo). */
  growthPerDay: number
  /** Factor más limitante ahora mismo y su intensidad 0–1. */
  limiting: StressFactor | null
  stress: number
  /** Hojas visibles emitidas; sirve para registrar «nueva hoja». */
  leaves: number
}

/** Cuerpo fructífero visible. Nace en celdas con biomasa fúngica suficiente. */
export interface FungusBody {
  id: string
  x: number
  z: number
  size: number
  ageDays: number
  seed: number
}

export interface WaterLedger {
  /** Agua inicial más toda la añadida por riego (L). */
  input: number
  /** Agua perdida al exterior por ventilación (L). */
  lost: number
}

export type EcoEventKind = 'watering' | 'fungi' | 'new-leaf' | 'deterioration' | 'death' | 'environment' | 'decomposition' | 'condensation' | 'adjustment' | 'balance' | 'fauna' | 'pruning'

/** Suceso real del modelo. `data` lleva los valores que lo causaron, nunca texto inventado. */
export interface EcoEvent {
  id: number
  minutes: number
  kind: EcoEventKind
  elementId?: string
  data: Record<string, number | string>
}

export const HISTORY_KEYS = ['temperature', 'humidity', 'soil', 'light', 'nutrients', 'health', 'springtails', 'isopods'] as const
export type HistoryKey = (typeof HISTORY_KEYS)[number]
/** Una muestra por hora durante treinta días. */
export const HISTORY_INTERVAL = 60
export const HISTORY_CAPACITY = 30 * 24 + 1
/** Muestras horarias contiguas, de la más antigua a la más reciente. La salud es null si no hay plantas. */
export type EcoHistory = Record<Exclude<HistoryKey, 'health'>, number[]> & { health: (number | null)[] }

export const SEVERITIES = ['info', 'notice', 'warning', 'critical'] as const
export type Severity = (typeof SEVERITIES)[number]
export const STRESS_FACTORS = ['light-low', 'light-high', 'drought', 'waterlogging', 'dry-air', 'cold', 'heat', 'nutrients', 'crowding', 'humid-air'] as const
export const SYSTEM_DIAGNOSES = ['soil-drying', 'nutrients-falling', 'waterlogged-base', 'fungi-favourable', 'decomposing', 'fauna-declining'] as const
export type DiagnosisKind = StressFactor | (typeof SYSTEM_DIAGNOSES)[number]

/** Lo que hace menguar a la fauna. */
export type FaunaCause = 'dry-soil' | 'flooded' | 'dry-air' | 'cold' | 'heat' | 'food'

/** Situación vigente con una causa comprobable en el modelo. `data` lleva las cifras que la demuestran. */
export interface Diagnosis {
  kind: DiagnosisKind
  severity: Severity
  /** Minuto simulado en el que empezó. */
  since: number
  /** Último minuto en el que la causa seguía presente: si queda atrás, está remitiendo. */
  seen: number
  /** Plantas implicadas; la primera, la más afectada. */
  plants: string[]
  data: Record<string, number | string>
}

export interface EcoState {
  /** Versión del esquema del estado ecológico. */
  version: 4
  /** Minutos simulados desde el día 0 a las 00:00. */
  minutes: number
  rng: number
  cells: EcoCells
  air: {
    temperature: number
    /** Vapor de agua en el aire (L de agua líquida equivalente). */
    vapor: number
    /** Humedad relativa media 0–1, derivada de vapor, volumen y temperatura. */
    humidity: number
  }
  /** Temperatura del cristal (°C). Por debajo del punto de rocío condensa. */
  glassTemperature: number
  /** Agua condensada en el cristal (L). */
  glassWater: number
  /** 0–1 para la representación visual del vaho. Deriva de glassWater y la superficie del cristal. */
  condensation: number
  /** Agua libre en la capa de drenaje (L). */
  drainageWater: number
  /** Agua en zonas de agua (L) por id de elemento. */
  ponds: Record<string, number>
  /** Luz exterior instantánea sobre el recipiente (0–1.5). */
  daylight: number
  plants: Record<string, PlantState>
  fungi: FungusBody[]
  ledger: WaterLedger
  events: EcoEvent[]
  nextEventId: number
  history: EcoHistory
  diagnoses: Diagnosis[]
  /** Horas seguidas en equilibrio, y la racha más larga. */
  balance: { hours: number; best: number }
}

export interface EcoSummary {
  airTemperature: number
  airHumidity: number
  /** Saturación media del sustrato: 1 es la capacidad de campo y por encima está encharcado. */
  soilMoisture: number
  /** Luz media a ras de suelo ahora. */
  light: number
  /** Reserva de nutrientes relativa a la fértil de referencia, 0–1+. */
  nutrients: number
  organic: number
  /** Salud media ponderada por tamaño de las plantas vivas; null si no hay plantas. */
  plantHealth: number | null
  plantCount: number
  aliveCount: number
  condensation: number
  /** Individuos de cada grupo de fauna. */
  fauna: Record<FaunaId, number>
  /** Total de agua dentro del sistema (L). */
  totalWater: number
  /** Agua del fondo que rebasa la capa de drenaje (L). */
  surplusWater: number
}

export type AdjustableMetric = 'soil' | 'nutrients'

export type EcoAction =
  /** Riego: en un punto con radio, o uniforme si no se indica posición. */
  | { type: 'water'; liters: number; x?: number; z?: number; radius?: number }
  | { type: 'fertilize'; units: number }
  /** Saca del fondo el agua que ya no cabe en la capa de drenaje, como con una jeringa. */
  | { type: 'drain' }
  /** Suelta fauna, repartida por donde mejor puede vivir. */
  | { type: 'introduce'; fauna: FaunaId; count: number }
  /** Poda plantas vivas; las especies que no lo admiten y las pequeñas se ignoran. */
  | { type: 'prune'; ids: readonly string[] }
  /** Fija una magnitud de golpe; después evoluciona por su cuenta. */
  | { type: 'set'; metric: AdjustableMetric; value: number }
  /** Tamaño ecológico (0–1) de plantas vivas. */
  | { type: 'grow'; sizes: Readonly<Record<string, number>> }
  /** Sustituye plantas por ejemplares sanos. */
  | { type: 'renew'; ids: readonly string[]; size: number }

/** Superficie pública que debe exportar `@/ecology` (index.ts). */
export interface EcologyEngine {
  createEcoState(design: DioramaDesign, options?: { startMinutes?: number; plantSize?: number | Record<string, number>; fauna?: Partial<Record<FaunaId, number>> }): EcoState
  /** Muta `state` un paso fijo. */
  stepEcosystem(state: EcoState, design: DioramaDesign): void
  /** Muta `state` avanzando ⌊minutes / STEP_MINUTES⌋ pasos. */
  advanceEcosystem(state: EcoState, design: DioramaDesign, minutes: number): void
  applyEcoAction(state: EcoState, design: DioramaDesign, action: EcoAction): void
  /**
   * Reconciliación tras editar el diseño (alta, baja, movimiento, cambio de capas o relieve).
   * Conserva el estado de lo que sigue existiendo y el balance de agua (lo retirado va a `ledger.lost`,
   * lo aportado por elementos nuevos a `ledger.input`).
   */
  syncEcoState(state: EcoState, design: DioramaDesign): void
  summarize(state: EcoState, design: DioramaDesign): EcoSummary
  /** Total de agua en todos los depósitos (L). Invariante: total = ledger.input − ledger.lost. */
  totalWater(state: EcoState): number
}
