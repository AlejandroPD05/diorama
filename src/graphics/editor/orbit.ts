import type { RootState } from '@react-three/fiber'

/** Cursor del lienzo; vacío, el normal. */
export function setCursor(get: () => RootState, cursor: string): void {
  get().gl.domElement.style.cursor = cursor
}

/** Cede el puntero a un gesto del editor, o lo devuelve a la cámara. */
export function setOrbitEnabled(get: () => RootState, enabled: boolean): void {
  const controls = get().controls as { enabled: boolean } | null
  if (controls) controls.enabled = enabled
}
