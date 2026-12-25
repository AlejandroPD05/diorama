interface Point { x: number; y: number }
/** Dos puntos del terrario tal como se ven en pantalla, en coordenadas de −1 a 1. */
export interface Seen { a: Point; b: Point }

/** Parte de una imagen guardada que se ve ahora, en coordenadas de textura: `uv · escala + desplazamiento`. */
export interface Window { scaleX: number; scaleY: number; x: number; y: number }

export interface Limits {
  /** Escala mínima: por debajo, la imagen ampliada se ve borrosa. */
  closest: number
  farthest: number
  /** Lo que puede faltar por un lado, en anchos de la imagen. */
  missing: number
}

/** Dónde queda la vista actual dentro de la guardada, o `null` si se sale de los límites. */
export function windowOf(before: Seen, now: Seen, { closest, farthest, missing }: Limits): Window | null {
  const axis = (p: 'x' | 'y') => {
    const scale = (before.b[p] - before.a[p]) / (now.b[p] - now.a[p])
    // En pantalla: antes = a₀ + (ahora − a₁) · escala. De −1…1 a 0…1 queda este desplazamiento.
    const shift = (before.a[p] - now.a[p] * scale + 1 - scale) / 2
    return { scale, shift, fits: scale >= closest && scale <= farthest && shift >= -missing && shift + scale <= 1 + missing }
  }
  const x = axis('x')
  const y = axis('y')
  return x.fits && y.fits ? { scaleX: x.scale, scaleY: y.scale, x: x.shift, y: y.shift } : null
}

/** ¿Hay que enseñar algo que la imagen no tiene? */
export const overflows = (w: Window): boolean => w.x < 0 || w.y < 0 || w.x + w.scaleX > 1 || w.y + w.scaleY > 1
