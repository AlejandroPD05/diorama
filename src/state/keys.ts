/** Campos que ya usan las teclas de edición para lo suyo: escribir, mover un control… */
export const isTextOrRange = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))

/** Un diálogo abierto se queda con el teclado. */
export const isDialogOpen = () => document.querySelector('dialog[open]') !== null

/** Aplica lo que se esté escribiendo en un campo, que normalmente espera a Intro o a perder el foco. */
export function commitTyping(): void {
  const focused = document.querySelector<HTMLInputElement>('input[type=text]:focus')
  focused?.blur()
}
