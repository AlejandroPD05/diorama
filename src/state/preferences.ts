export type Theme = 'light' | 'dark'
export type Origin = 'new' | 'demo'
/** Calidad de la imagen: `auto` la decide el equipo. */
export type QualityChoice = 'auto' | 'high' | 'light'
export interface Preferences {
  theme: Theme
  /** Guías ya terminadas u omitidas. */
  guidesSeen: Origin[]
  /** Sonido ambiental. */
  sound: boolean
  quality: QualityChoice
}

const KEY = 'diorama.preferences.v1'

export function loadPreferences(): Preferences {
  try {
    const raw = (JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}) as { theme?: unknown; guidesSeen?: unknown; sound?: unknown; quality?: unknown }
    return {
      theme: raw.theme === 'dark' ? 'dark' : 'light',
      guidesSeen: Array.isArray(raw.guidesSeen) ? raw.guidesSeen.filter((g): g is Origin => g === 'new' || g === 'demo') : [],
      sound: raw.sound === true,
      quality: raw.quality === 'high' || raw.quality === 'light' ? raw.quality : 'auto',
    }
  } catch {
    return { theme: 'light', guidesSeen: [], sound: false, quality: 'auto' }
  }
}

export function savePreferences(patch: Partial<Preferences>) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...loadPreferences(), ...patch }))
  } catch {
    // Sin almacenamiento (modo privado estricto) la preferencia dura lo que la sesión.
  }
}
