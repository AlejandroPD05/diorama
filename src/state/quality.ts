import { create } from 'zustand'
import { loadPreferences, savePreferences, type QualityChoice } from './preferences'

export type Quality = 'high' | 'light'

const SOFTWARE = /swiftshader|llvmpipe|softpipe|basic render|software/i

/** Firefox da el nombre real directamente y avisa si se le pide la extensión; los demás solo lo dan con ella. */
function rendererOf(gl: WebGL2RenderingContext): string {
  const name = String(gl.getParameter(gl.RENDERER))
  const info = /^WebKit/.test(name) ? gl.getExtension('WEBGL_debug_renderer_info') : null
  return info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : name
}

/**
 * ¿Dibuja el procesador en vez de la tarjeta gráfica? El navegador lo reconoce al negarse a dar un contexto rápido.
 * Los que no hacen caso de esa petición suelen decirlo en el nombre.
 */
function drawsInSoftware(): boolean {
  if (typeof document === 'undefined') return false
  const context = (options?: WebGLContextAttributes) => document.createElement('canvas').getContext('webgl2', options)
  try {
    const fast = context({ failIfMajorPerformanceCaveat: true })
    return fast ? SOFTWARE.test(rendererOf(fast)) : context() !== null
  } catch {
    return false
  }
}

interface QualityState {
  choice: QualityChoice
  /** El navegador no usa la tarjeta gráfica. */
  software: boolean
  /** Ni con la resolución más baja se movía con soltura. Dura lo que la sesión. */
  struggling: boolean
  choose(choice: QualityChoice): void
  giveUp(): void
}

export const qualityOf = ({ choice, software, struggling }: Pick<QualityState, 'choice' | 'software' | 'struggling'>): Quality =>
  choice === 'auto' ? (software || struggling ? 'light' : 'high') : choice

export const useQuality = create<QualityState>()((set) => ({
  choice: loadPreferences().quality,
  software: drawsInSoftware(),
  struggling: false,
  choose: (choice) => {
    savePreferences({ quality: choice })
    set({ choice })
  },
  giveUp: () => set({ struggling: true }),
}))
