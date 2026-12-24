import { parseProject, serializeProject, type ParseFailure, type ParseResult, type Project } from './project'

const PREFIX = 'diorama.project.'
const LAST = 'diorama.last-project'

export type SaveFailure =
  /** El navegador no deja más espacio. */
  | 'full'
  /** No hay almacenamiento (bloqueado por el usuario o por la política del navegador). */
  | 'unavailable'
  /** Otra pestaña ha guardado o borrado este proyecto. */
  | 'conflict'

export type SaveResult = { ok: true; revision: number } | { ok: false; reason: SaveFailure }

export interface ProjectEntry {
  id: string
  /** null si el archivo no se puede leer. */
  project: Project | null
  failure?: ParseFailure
}

/**
 * Proyectos en el almacenamiento del navegador, uno por clave. Se usa localStorage y no IndexedDB porque
 * escribe de forma síncrona: es lo único que garantiza guardar en el instante en que se cierra la pestaña.
 */
export class ProjectStore {
  private readonly storage: () => Storage
  /** Acceder a `localStorage` puede lanzar, así que se pide en cada operación. */
  constructor(storage: () => Storage) {
    this.storage = storage
  }

  read(id: string): ParseResult | null {
    try {
      const source = this.storage().getItem(PREFIX + id)
      if (source === null) return null
      const result = parseProject(source)
      // Manda la clave: un archivo copiado a mano podría llevar dentro otro id.
      return result.ok ? { ...result, project: { ...result.project, id } } : result
    } catch {
      return null
    }
  }

  /** Escribe solo si lo guardado sigue siendo la revisión de la que parte el proyecto. */
  save(project: Project): SaveResult {
    let storage: Storage
    let stored: string | null
    try {
      storage = this.storage()
      stored = storage.getItem(PREFIX + project.id)
    } catch {
      return { ok: false, reason: 'unavailable' }
    }
    if (revisionOf(stored) !== project.revision) return { ok: false, reason: 'conflict' }
    const revision = project.revision + 1
    try {
      storage.setItem(PREFIX + project.id, serializeProject({ ...project, revision }))
      return { ok: true, revision }
    } catch (error) {
      return { ok: false, reason: isQuotaError(error) ? 'full' : 'unavailable' }
    }
  }

  /** Cambia solo el nombre dentro del archivo: lo demás queda como estaba, también lo que no se sepa leer. */
  rename(id: string, name: string): SaveResult {
    try {
      const storage = this.storage()
      const raw = JSON.parse(storage.getItem(PREFIX + id) ?? 'null') as { revision?: unknown } | null
      if (typeof raw?.revision !== 'number') return { ok: false, reason: 'conflict' }
      const revision = raw.revision + 1
      storage.setItem(PREFIX + id, JSON.stringify({ ...raw, name, revision }))
      return { ok: true, revision }
    } catch (error) {
      return { ok: false, reason: isQuotaError(error) ? 'full' : 'unavailable' }
    }
  }

  remove(id: string): boolean {
    try {
      this.storage().removeItem(PREFIX + id)
      if (this.lastId() === id) this.storage().removeItem(LAST)
      return true
    } catch {
      return false
    }
  }

  private ids(): string[] {
    const storage = this.storage()
    return Array.from({ length: storage.length }, (_, i) => storage.key(i) ?? '').filter((k) => k.startsWith(PREFIX)).map((k) => k.slice(PREFIX.length))
  }

  /** ¿Hay algún proyecto, aunque no se pueda leer? No abre los archivos. */
  get isEmpty(): boolean {
    try {
      return this.ids().length === 0
    } catch {
      return true
    }
  }

  /** Todos los proyectos, del más reciente al más antiguo; al final, los ilegibles. */
  list(): ProjectEntry[] {
    try {
      const entries = this.ids().map((id): ProjectEntry => {
        const result = this.read(id)
        return result?.ok ? { id, project: result.project } : { id, project: null, failure: result?.reason ?? 'damaged' }
      })
      return entries.sort((a, b) => (b.project?.updatedAt ?? 0) - (a.project?.updatedAt ?? 0))
    } catch {
      return []
    }
  }

  lastId(): string | null {
    try {
      return this.storage().getItem(LAST)
    } catch {
      return null
    }
  }

  rememberLast(id: string): void {
    try {
      this.storage().setItem(LAST, id)
    } catch {
      // Solo es una comodidad: sin ella se ofrece el proyecto más reciente.
    }
  }
}

/** Revisión guardada; 0 si no hay archivo. Uno ilegible cuenta como distinto: nunca se pisa sin más. */
function revisionOf(source: string | null): number {
  if (source === null) return 0
  try {
    const revision = (JSON.parse(source) as { revision?: unknown } | null)?.revision
    return typeof revision === 'number' ? revision : -1
  } catch {
    return -1
  }
}

const isQuotaError = (e: unknown) => e instanceof DOMException && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED')
