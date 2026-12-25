export interface Step {
  /** Píxeles del lienzo por píxel de pantalla. */
  ratio: number
  /** Milisegundos entre sombras nuevas; 0 las rehace en cada fotograma. */
  shadowEvery: number
}

const RATIOS = [1.5, 1.25, 1, 0.8, 0.65]
const SHADOW_EVERY = 100

/** Escalones de más a menos calidad. Desde el segundo, las sombras se rehacen diez veces por segundo. */
export const stepsFor = (ratio: number): Step[] =>
  [{ ratio, shadowEvery: 0 }, { ratio, shadowEvery: SHADOW_EVERY }, ...RATIOS.filter((r) => r < ratio).map((r) => ({ ratio: r, shadowEvery: SHADOW_EVERY }))]

/** Fotogramas por segundo: por debajo se nota a tirones, por encima sobra equipo y con menos ni el último escalón sirve. */
const LOW = 45
const HIGH = 57
const HOPELESS = 20
/** Segundos seguidos que hacen falta para decidir: un pico suelto no es un equipo lento. */
const DOWN_AFTER = 2
const UP_AFTER = 20
const GIVE_UP_AFTER = 5
/** Veces que un escalón puede quedarse corto antes de no volver a él: la primera pudo ser culpa de otro programa. */
const CHANCES = 2

export interface Tuning {
  step: number
  slow: number
  fast: number
  hopeless: number
  /** Veces que se ha quedado corto cada escalón. */
  failed: number[]
  /** Fotogramas por segundo que había al empezar a bajar. */
  before: number
  /** Bajar no sirve: el límite no está en la gráfica (por ejemplo, un ahorro de batería a 30 por segundo). */
  settled: boolean
}

export const startTuning = (): Tuning => ({ step: 0, slow: 0, fast: 0, hopeless: 0, failed: [], before: 0, settled: false })

/** Añade un segundo de medida. `giveUp` pide pasar a la escena ligera. */
export function tune(t: Tuning, fps: number, last: number): Tuning & { giveUp: boolean } {
  const next = { ...t, slow: fps < LOW ? t.slow + 1 : 0, fast: fps >= HIGH ? t.fast + 1 : 0, hopeless: t.step === last && fps < HOPELESS ? t.hopeless + 1 : 0 }
  const moveTo = (step: number) => ({ ...next, step, slow: 0, fast: 0, hopeless: 0, giveUp: false })
  if (next.hopeless >= GIVE_UP_AFTER) return { ...next, giveUp: true }
  if (t.settled) return { ...next, giveUp: false }
  if (next.slow >= DOWN_AFTER) {
    if (t.step < last) {
      const failed = [...t.failed]
      failed[t.step] = (failed[t.step] ?? 0) + 1
      return { ...moveTo(t.step + 1), failed, before: t.step === 0 ? fps : t.before }
    }
    if (fps >= HOPELESS && fps < t.before * 1.15) return { ...moveTo(Math.min(1, last)), settled: true }
  }
  if (next.fast >= UP_AFTER && t.step > 0 && (t.failed[t.step - 1] ?? 0) < CHANCES) return moveTo(t.step - 1)
  return { ...next, giveUp: false }
}
