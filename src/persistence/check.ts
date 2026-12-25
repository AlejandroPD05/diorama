/** Comprobaciones de datos leídos de disco. Cada fallo dice en qué ruta está el problema. */
export class InvalidData extends Error {}

export type Json = Record<string, unknown>

export function record(value: unknown, path: string): Json {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new InvalidData(`${path}: se esperaba un objeto`)
  return value as Json
}

export function list(value: unknown, path: string, length?: number): unknown[] {
  if (!Array.isArray(value)) throw new InvalidData(`${path}: se esperaba una lista`)
  if (length !== undefined && value.length !== length) throw new InvalidData(`${path}: ${value.length} valores en lugar de ${length}`)
  return value
}

export function text(value: unknown, path: string): string {
  if (typeof value !== 'string' || value === '') throw new InvalidData(`${path}: se esperaba un texto`)
  return value
}

/** NaN e Infinity llegan aquí como null: JSON no los representa. */
export function number(value: unknown, path: string, min = -Infinity, max = Infinity): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) throw new InvalidData(`${path}: número no válido`)
  return value
}

export function flag(value: unknown, path: string): boolean {
  if (typeof value !== 'boolean') throw new InvalidData(`${path}: se esperaba verdadero o falso`)
  return value
}

export function oneOf<T extends string | number>(value: unknown, options: readonly T[], path: string): T {
  if (!options.includes(value as T)) throw new InvalidData(`${path}: valor desconocido`)
  return value as T
}

export function numbers(value: unknown, path: string, length: number, min?: number, max?: number): number[] {
  return list(value, path, length).map((v, i) => number(v, `${path}[${i}]`, min, max))
}
