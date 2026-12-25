/** Avisos entre el ritmo ligero y el resto de la escena. */
export const pace = {
  /** Alguien ha dibujado en el lienzo algo que no es la vista: hay que repetirla. */
  repaint: false,
  /** La cámara o el terrario se están moviendo: lo que pueda esperar, que espere. */
  moving: false,
  /** Se está dibujando por trozos una imagen quieta: la luz no puede cambiar de un trozo al siguiente. */
  exposing: false,
}
