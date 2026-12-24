import type { Reading } from './calibration'

/** Encabezado del archivo de ejemplo, y el orden en el que se escriben las lecturas. */
export const READINGS_HEADER = 'fecha;temperatura (°C);humedad del aire (%);humedad del sustrato (%);riego (ml)'

type Column = 'date' | 'time' | 'temperature' | 'humidity' | 'soil' | 'water'
/** El orden importa: «humedad del sustrato» es del suelo antes que del aire, y «temperatura» no es un tiempo. */
const COLUMNS: readonly [Column, RegExp][] = [
  ['soil', /sustrato|suelo|tierra|soil|substrate/], ['water', /riego|agua|water|irrig/], ['temperature', /temp|°c|ºc/],
  ['humidity', /humedad|humidity|\brh\b|\bhr\b/], ['date', /fecha|date|momento|timestamp|datetime/], ['time', /hora|time/],
]

const fold = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase()

/** Minutos desde 1970 de una fecha y hora locales. Sirve igual en cualquier zona: solo se guardan fecha y reloj. */
export const localMinutes = (year: number, month: number, day: number, hour: number, minute: number): number => Date.UTC(year, month - 1, day, hour, minute) / 60_000

function parseMoment(source: string): number | null {
  const s = source.trim()
  const iso = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::\d{2}(?:[.,]\d+)?)?)?/.exec(s)
  const european = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?:[,\s]+(\d{1,2}):(\d{2})(?::\d{2})?)?/.exec(s)
  const parts = iso ? [iso[1], iso[2], iso[3], iso[4], iso[5]] : european ? [european[3], european[2], european[1], european[4], european[5]] : null
  if (!parts) return null
  const [year, month, day, hour, minute] = parts.map((p) => Number(p ?? 0)) as [number, number, number, number, number]
  const minutes = localMinutes(year, month, day, hour, minute)
  const check = new Date(minutes * 60_000)
  // Un 31 de febrero se convertiría en marzo sin avisar.
  return check.getUTCMonth() === month - 1 && check.getUTCDate() === day && hour < 24 && minute < 60 && year >= 1971 ? minutes : null
}

function parseNumber(source: string): number | null {
  const s = source.replace(/[%°ºC\s]|ml/gi, '')
  // Vacío no es cero: es que no se midió.
  if (!s || /^(-+|n\/?a|nan|null)$/i.test(s)) return null
  const value = Number(s.replace(',', '.'))
  return Number.isFinite(value) ? value : NaN
}

export interface ParsedReadings {
  readings: Reading[]
  /** Filas que no se han podido entender. */
  rejected: number
}
export type ReadingsProblem = 'empty' | 'no-date' | 'no-values'

/**
 * Lee las lecturas de una hoja de cálculo o de un registrador. Las columnas se reconocen por su encabezado; el
 * separador puede ser punto y coma, tabulador o coma, y los decimales, coma o punto.
 */
export function parseReadings(source: string): ParsedReadings | { problem: ReadingsProblem } {
  const lines = source.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim())
  if (lines.length < 2) return { problem: 'empty' }
  const separator = [';', '\t', ','].find((s) => lines[0]!.includes(s)) ?? ';'
  const cellsOf = (line: string) => line.split(separator).map((c) => c.trim().replace(/^"(.*)"$/, '$1'))
  const at: Partial<Record<Column, number>> = {}
  cellsOf(lines[0]!).forEach((title, i) => {
    const column = COLUMNS.find(([id, pattern]) => at[id] === undefined && pattern.test(fold(title)))
    if (column) at[column[0]] = i
  })
  // Una sola columna llamada «hora» o «time» puede traer también la fecha.
  if (at.date === undefined && at.time !== undefined) [at.date, at.time] = [at.time, undefined]
  if (at.date === undefined) return { problem: 'no-date' }
  if (at.temperature === undefined && at.humidity === undefined && at.soil === undefined) return { problem: 'no-values' }
  const rows = lines.slice(1).map(cellsOf)
  const read = (cells: string[], column: Column) => (at[column] === undefined ? null : parseNumber(cells[at[column]!] ?? ''))
  // Hay registradores que dan la humedad de 0 a 1.
  const share = (column: 'humidity' | 'soil') => {
    const values = rows.map((r) => read(r, column)).filter((v): v is number => v !== null && !Number.isNaN(v))
    return values.length > 0 && Math.max(...values) <= 1 ? 1 : 100
  }
  const air = share('humidity'), soil = share('soil')
  const readings: Reading[] = []
  let rejected = 0
  for (const cells of rows) {
    const minutes = parseMoment(`${cells[at.date] ?? ''} ${at.time === undefined ? '' : (cells[at.time] ?? '')}`)
    const reading: Reading = {
      minutes: minutes ?? 0, temperature: read(cells, 'temperature'), humidity: scaled(read(cells, 'humidity'), air), soil: scaled(read(cells, 'soil'), soil), water: scaled(read(cells, 'water'), 1000),
    }
    if (minutes === null || !isPlausible(reading)) rejected++
    else readings.push(reading)
  }
  return { readings, rejected }
}

const scaled = (v: number | null, by: number) => (v === null ? null : v / by)
const within = (v: number | null, low: number, high: number) => v === null || (v >= low && v <= high)

/** Hay algo medido y nada imposible. */
export const isPlausible = (r: Reading): boolean =>
  within(r.temperature, -40, 80) && within(r.humidity, 0, 1) && within(r.soil, 0, 1.5) && within(r.water, 0, 50)
  && (r.temperature !== null || r.humidity !== null || r.soil !== null || (r.water ?? 0) > 0)

const pad = (n: number) => String(n).padStart(2, '0')

export function writeReadings(readings: readonly Reading[]): string {
  const cell = (v: number | null, by: number, digits: number) => (v === null ? '' : String(Number((v * by).toFixed(digits))).replace('.', ','))
  return [READINGS_HEADER, ...readings.map((r) => {
    const d = new Date(r.minutes * 60_000)
    const moment = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`
    return [moment, cell(r.temperature, 1, 2), cell(r.humidity, 100, 1), cell(r.soil, 100, 1), cell(r.water, 1000, 0)].join(';')
  })].join('\r\n')
}

/** Une lecturas nuevas a las que ya había: la última escrita de un mismo minuto sustituye a la anterior. */
export function mergeReadings(old: readonly Reading[], added: readonly Reading[]): Reading[] {
  const all = new Map(old.map((r) => [r.minutes, r]))
  for (const r of added) all.set(r.minutes, r)
  return [...all.values()].sort((a, b) => a.minutes - b.minutes)
}
