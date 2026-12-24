/** Una medición de un terrario real. Los campos que no se han medido quedan a null. */
export interface Reading {
  /** Minutos desde 1970 en hora local: la hora del día es la que decide la luz. */
  minutes: number
  /** °C del aire interior. */
  temperature: number | null
  /** Humedad relativa del aire interior (0–1). */
  humidity: number | null
  /** Humedad del sustrato (0 = seco, 1 = todo lo que retiene). */
  soil: number | null
  /** Litros regados justo después de medir. */
  water: number | null
}

export const MAGNITUDES = ['temperature', 'humidity', 'soil'] as const
export type Magnitude = (typeof MAGNITUDES)[number]

/** Correcciones del modelo para un terrario concreto. Con los valores neutros no cambia nada. */
export interface CalibrationFactors {
  /** Cuánto calienta la luz, respecto al modelo general. */
  warming: number
  /** Cuánto evapora el suelo y transpiran las plantas. */
  evaporation: number
  /** Cuánto aire se escapa con la misma apertura de la tapa. */
  leakage: number
  /** Diferencia de la sala con la temperatura indicada (°C). */
  roomOffset: number
}
export const FACTOR_IDS = ['warming', 'evaporation', 'leakage', 'roomOffset'] as const satisfies readonly (keyof CalibrationFactors)[]
export const NEUTRAL: CalibrationFactors = { warming: 1, evaporation: 1, leakage: 1, roomOffset: 0 }
export const FACTOR_RANGE: Record<keyof CalibrationFactors, readonly [number, number]> = {
  warming: [0.2, 5], evaporation: [0.2, 5], leakage: [0.1, 40], roomOffset: [-6, 6],
}

/** Error medio absoluto de cada magnitud; null si no se ha medido. */
export type CalibrationError = Record<Magnitude, number | null>

export interface CalibrationFit {
  factors: CalibrationFactors
  before: CalibrationError
  after: CalibrationError
  /** Lecturas con las que se ajustó. */
  readings: number
}

export interface Calibration {
  readings: Reading[]
  fit: CalibrationFit | null
}

export const MAX_READINGS = 2000
