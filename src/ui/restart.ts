import type { Project } from '@/persistence/project'

/** Lo que pasa al reiniciar un proyecto. */
export function restartEffect(start: Project['start']): string {
  const hadFauna = Object.values(start?.fauna ?? {}).some((n) => n > 0)
  return `El terrario se queda como lo has construido, pero el ecosistema vuelve al día 1${hadFauna ? ', con las plantas y la fauna con las que empezó' : ', sin la fauna que se haya soltado'}. No se puede deshacer.`
}
