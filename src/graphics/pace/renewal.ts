/** Con la simulación en marcha, la imagen quieta se renueva como mucho cada tanto (ms), y ocupa como mucho una quinta parte del tiempo. */
const RENEW = { soonest: 2500, latest: 10_000, share: 5 }
/** Retraso (minutos simulados) a partir del que, con el tiempo acelerado, se dibuja otra imagen. */
const BEHIND = 20

export interface Lag {
  /** El tiempo vuela: importa más seguir la luz que ver cada hoja. */
  racing: boolean
  /** El tiempo está detenido. */
  stopped: boolean
  /** Minutos simulados entre la imagen y la escena. */
  behind: number
  /** Milisegundos desde que se terminó la imagen, y los que costó. */
  sinceDrawn: number
  cost: number
}

/** Imagen que hace falta con la cámara quieta porque ha pasado el tiempo: un borrador, una definida o ninguna. */
export function renewal({ racing, stopped, behind, sinceDrawn, cost }: Lag): 'draft' | 'fine' | null {
  if (behind <= 0) return null
  if (racing) return behind >= BEHIND ? 'draft' : null
  if (stopped) return 'fine'
  return sinceDrawn > Math.min(RENEW.latest, Math.max(RENEW.soonest, cost * RENEW.share)) ? 'fine' : null
}

/** Píxeles que puede tener, como mucho, una imagen con más resolución que la pantalla. Cada uno ocupa 8 bytes, y puede haber tres. */
const MOST_PIXELS = 7e6
/** Por debajo de esto no se nota lo que cuesta. */
const WORTHWHILE = 1.3

/** Píxeles de imagen por píxel de pantalla con los que se remata la vista quieta, para que lo fino no se rompa en motas; 0 si no compensa. */
export function finestRatio(width: number, height: number): number {
  const ratio = Math.min(2, Math.sqrt(MOST_PIXELS / Math.max(1, width * height)))
  return ratio < WORTHWHILE ? 0 : ratio
}
