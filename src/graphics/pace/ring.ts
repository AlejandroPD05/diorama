/** Vistas repartidas alrededor del terrario. Con doce, ninguna queda a más de 15° de la cámara. */
export const RING_VIEWS = 12
/** Cambios de altura (rad), de distancia y de hora (minutos simulados) a partir de los que conviene repetir una vista. */
const HIGHER = 0.16
const CLOSER = 1.45
export const LATER = 30
/** Con la luz de más de una hora de diferencia ya no se puede mezclar con las demás. */
const TOO_LATE = 60

/** Desde dónde se mira: ángulos alrededor del terrario (rad), distancia, proporción de la imagen y hora. */
export interface Place { theta: number; phi: number; distance: number; aspect: number; minutes: number }

/** Azimut de cada vista. Son fijos: al girar a la misma altura, las que ya hay siguen valiendo. */
export const azimuthOf = (index: number) => (index * 2 * Math.PI) / RING_VIEWS

const between = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

export function isUsable(drawn: Place, now: Place): boolean {
  return Math.abs(drawn.aspect - now.aspect) < 1e-3 && Math.abs(drawn.minutes - now.minutes) < TOO_LATE
}

function isCurrent(drawn: Place, now: Place): boolean {
  const zoom = drawn.distance / now.distance
  return isUsable(drawn, now) && Math.abs(drawn.phi - now.phi) < HIGHER && zoom < CLOSER && zoom > 1 / CLOSER && Math.abs(drawn.minutes - now.minutes) < LATER
}

/** La vista que más falta hace, empezando por las que están al lado; `null` si están todas al día. */
export function nextInRing(drawn: readonly (Place | null)[], now: Place): number | null {
  let best: number | null = null
  for (let i = 0; i < RING_VIEWS; i++) {
    const place = drawn[i]
    if (place && isCurrent(place, now)) continue
    if (best === null || between(azimuthOf(i), now.theta) < between(azimuthOf(best), now.theta)) best = i
  }
  return best
}

/**
 * Cuánto terrario le falta a una vista guardada para lo que se ve ahora, de 0 a 1 o más. Las tres medidas son radios a la
 * distancia del terrario: lo que abarca la guardada, lo que abarca la cámara y lo que ocupa el terrario.
 */
export function missing(drawn: number, now: number, vessel: number): number {
  return Math.max(0, Math.min(vessel, now) / drawn - 1)
}
