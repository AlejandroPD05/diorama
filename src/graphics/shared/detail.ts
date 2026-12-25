/**
 * Detalle con el que se construye la escena. Lo fija DioramaCanvas antes de montarla, y al cambiar se monta
 * otra entera: así ninguna malla necesita saber pasar de un detalle a otro.
 */
export const detail = {
  /** Menos triángulos y sombreado más simple, para equipos que dibujan sin tarjeta gráfica. */
  light: false,
}

/** En ligero hay un tercio de los mechones de musgo, más grandes, que cubren lo mismo. */
export const mossThinning = () => (detail.light ? { every: 3, size: 1.5 } : { every: 1, size: 1 })
