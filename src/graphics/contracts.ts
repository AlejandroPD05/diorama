import type { DioramaDesign, EnvironmentSettings } from '@/domain/types'
import type { EcoState } from '@/ecology/types'

/**
 * Los componentes 3D nunca se suscriben al estado ecológico por React: lo leen dentro de useFrame
 * con este acceso, para que simular no provoque renders. Se vuelve a renderizar solo al cambiar el diseño.
 */
export type GetEco = () => EcoState

export interface SceneProps {
  design: DioramaDesign
  getEco: GetEco
}

/** Hora y luz con las que se dibuja la escena. No siempre son las del ecosistema: en el modo creativo la hora la elige el usuario. */
export type GetSceneLight = () => { minutes: number; environment: Pick<EnvironmentSettings, 'photoperiod' | 'lightIntensity'> }

/** Orden de dibujo. Transparentes de dentro afuera: así el cristal nunca oculta el contenido. */
export const RENDER_ORDER = {
  glassBack: 1,
  water: 10,
  particles: 15,
  condensation: 20,
  glassFront: 30,
} as const
