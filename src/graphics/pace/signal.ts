import type { PerspectiveCamera, Vector3 } from 'three'

/** Avisos entre el ritmo ligero y el resto de la escena. */
export const pace = {
  /** Alguien ha dibujado en el lienzo algo que no es la vista: hay que repetirla. */
  repaint: false,
  /** La cámara o el terrario se están moviendo: lo que pueda esperar, que espere. */
  moving: false,
  /** Se está dibujando por trozos una imagen quieta: la luz no puede cambiar de un trozo al siguiente. */
  exposing: false,
  /** El tiempo simulado vuela: la luz ya no se acerca poco a poco, salta a su hora. */
  racing: false,
  /** Compone lo ya dibujado visto desde otra cámara, sin dibujar la escena. Solo en calidad ligera. Puede que aún no haya imagen, o que no abarque el terrario entero. */
  portrait: null as ((camera: PerspectiveCamera, target: Vector3) => 'drawn' | 'later' | 'cropped') | null,
}
