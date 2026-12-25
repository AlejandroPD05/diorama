import { create } from 'zustand'
import { BIOMES, type BiomeId } from '@/domain/biomes'
import { createDemoDesign } from '@/domain/demo'
import { YOUNG_PLANT_SIZE } from '@/domain/extent'
import { packTerrarium, SHARE_KEY, shareable, type SharedTerrarium, unpackTerrarium } from '@/persistence/share'
import { createEmptyDesign } from '@/domain/starter'
import type { ContainerKind, DioramaDesign } from '@/domain/types'
import { MAX_FILE_BYTES } from '@/persistence/file'
import { DEFAULT_VIEW_HOUR, type EcoStart, firstDay, type Mode, parseProject, PROJECT_VERSION, serializeProject, type Project } from '@/persistence/project'
import { ProjectStore, type ProjectEntry, type SaveFailure } from '@/persistence/store'
import { useEditor } from './editor'
import { commitTyping } from './keys'
import type { Origin } from './preferences'
import { clock, getEco, useStudio } from './studio'

/** Lo que identifica al proyecto abierto; el contenido vivo está en el estudio y en el estado ecológico. */
type Identity = Pick<Project, 'id' | 'createdAt' | 'revision' | 'origin' | 'plantSize' | 'start' | 'thumbnail'>

export type SaveStatus = 'saved' | 'dirty' | 'failed'

/** Espera tras la última edición antes de guardar. */
const EDIT_DELAY_MS = 1000
/** Cada cuánto se guarda lo que solo ha cambiado por el paso del tiempo. */
const EVOLUTION_INTERVAL_MS = 10_000
export const MAX_NAME = 60

export const projectStore = new ProjectStore(() => window.localStorage)

let takeThumbnail: (() => string | undefined) | null = null
/** La escena ofrece aquí su captura; el estado no conoce el lienzo. */
export const provideThumbnail = (capture: (() => string | undefined) | null) => {
  takeThumbnail = capture
}

interface ProjectsState {
  screen: 'welcome' | 'studio'
  current: Identity | null
  /** Último proyecto usado, para ofrecer continuarlo. */
  resumable: { id: string; name: string; day: number; thumbnail?: string } | null
  /** Hay proyectos guardados, aunque alguno no se pueda leer. */
  hasProjects: boolean
  status: SaveStatus
  failure: SaveFailure | null
  savedAt: number | null
  /** Contenido del diálogo de proyectos. Se lee al abrirlo, no se mantiene al día. */
  /** Terrario que ha llegado en un enlace y espera a que se decida abrirlo. */
  shared: SharedTerrarium | null
  entries: ProjectEntry[]
  /** Error al abrir, copiar o renombrar otro proyecto. */
  problem: string | null
  createEmpty(container: ContainerKind, mode?: Mode, biome?: BiomeId): void
  openDemo(biome?: BiomeId): void
  open(id: string): boolean
  /** Vuelve al inicio tras guardar. Con `discard` sale aunque lo último no se haya podido guardar. */
  goHome(discard?: boolean): void
  save(): boolean
  saveAsCopy(): void
  refreshEntries(): void
  /** Actualiza la miniatura del proyecto abierto. Devuelve false si aún no hay nada que enseñar. */
  refreshThumbnail(): boolean
  duplicate(id: string): void
  /** Contenido de un proyecto para guardarlo como archivo; null si no se puede leer. */
  exportFile(id: string): { name: string; content: string } | null
  /** Añade como proyecto nuevo el contenido de un archivo y lo abre. */
  importFile(file: Pick<File, 'size' | 'text'>): Promise<boolean>
  /** Enlace que reproduce un proyecto. Null si no se puede leer o el navegador no sabe comprimirlo. */
  shareLink(id: string): Promise<string | null>
  /** Lee la parte del enlace que va tras la almohadilla. Lo que no es un terrario se ignora. */
  receive(hash: string): Promise<void>
  openShared(): void
  rename(id: string, name: string): void
  remove(id: string): void
  restart(): void
}

const studio = () => useStudio.getState()

/** Minutos simulados en el último guardado: dice si el tiempo ha avanzado desde entonces. */
let savedMinutes = 0

function snapshotProject(identity: Identity): Project {
  const { projectName, design, speed, paused, mode, viewHour } = studio()
  return {
    format: 'diorama', version: PROJECT_VERSION, ...identity, name: projectName, updatedAt: Date.now(),
    clock: { speed, paused, queuedMinutes: clock.queuedMinutes }, design, mode, viewHour, eco: getEco(),
  }
}

/** «Mi terrario», «Mi terrario 2»… */
function freeName(base: string, entries: readonly ProjectEntry[]): string {
  const taken = new Set(entries.map((e) => e.project?.name))
  if (!taken.has(base)) return base
  for (let n = 2; ; n++) if (!taken.has(`${base} ${n}`)) return `${base} ${n}`
}

function build(name: string, origin: Origin, design: DioramaDesign, plantSize: number, paused: boolean, mode: Mode = 'ecosystem', start?: EcoStart): Project {
  const now = Date.now()
  return {
    format: 'diorama', version: PROJECT_VERSION, id: crypto.randomUUID(), name, createdAt: now, updatedAt: now, revision: 0, origin, plantSize, mode, viewHour: DEFAULT_VIEW_HOUR,
    clock: { speed: 1, paused, queuedMinutes: 0 }, design, eco: firstDay(design, plantSize, start),
    ...(start ? { start } : {}),
  }
}

/** Habitantes con los que nace la demostración de un bioma. */
const demoStart = (biome: BiomeId): EcoStart => ({ sizes: {}, fauna: { springtails: 0, isopods: 0, ...BIOMES[biome].demo.fauna } })

/** La demostración de un bioma, ya en marcha y con su fauna. */
function buildDemo(biome: BiomeId, entries: readonly ProjectEntry[] = []): Project {
  const { name, plantSize } = BIOMES[biome].demo
  return build(freeName(name, entries), 'demo', createDemoDesign(biome), plantSize, false, 'ecosystem', demoStart(biome))
}

/** El terrario de un enlace empieza en su primer día, con las plantas y la fauna que tenía al compartirlo. */
function buildShared(shared: SharedTerrarium, entries: readonly ProjectEntry[] = []): Project {
  const { design, plantSize, sizes, fauna, mode } = shared
  const name = shared.name.trim().slice(0, MAX_NAME) || 'Terrario compartido'
  return build(freeName(name, entries), 'demo', design, plantSize, false, mode, { sizes, fauna })
}

const UNREADABLE = {
  damaged: 'Este proyecto está dañado y no se puede abrir.',
  newer: 'Este proyecto se guardó con una versión más reciente de DIORAMA. Recarga la página para actualizarla.',
} as const

const ECO_RESET = 'El estado del ecosistema estaba dañado: el terrario se conserva y la simulación empieza de nuevo.'

const FAILURE_TEXT: Record<SaveFailure, string> = {
  full: 'No queda espacio en el navegador. Elimina algún proyecto.',
  unavailable: 'El navegador no permite guardar datos de esta página.',
  conflict: 'Otra pestaña ha cambiado este proyecto.',
}
export const describeFailure = (f: SaveFailure) => FAILURE_TEXT[f]

export const useProjects = create<ProjectsState>()((set, get) => {
  /** Pone un proyecto en pantalla. */
  const enter = (project: Project) => {
    studio().load(project)
    useEditor.getState().reset()
    savedMinutes = project.eco.minutes
    const { id, createdAt, revision, origin, plantSize, start, thumbnail } = project
    set({ screen: 'studio', current: { id, createdAt, revision, origin, plantSize, start, thumbnail }, status: 'saved', failure: null, savedAt: revision ? project.updatedAt : null, problem: null })
    projectStore.rememberLast(id)
  }
  const start = (project: Project) => {
    enter(project)
    get().save()
  }
  /** Escribe el proyecto abierto si hay algo nuevo. Devuelve false si se perdería algo al dejarlo. */
  const settle = () => !get().current || (get().status === 'saved' && getEco().minutes === savedMinutes) || get().save()
  const blocked = () => {
    const { failure } = get()
    set({ problem: `No se ha guardado el proyecto abierto. ${failure ? FAILURE_TEXT[failure] : ''}`.trim() })
  }

  return {
    screen: 'welcome',
    current: null,
    resumable: null,
    hasProjects: false,
    status: 'saved',
    failure: null,
    savedAt: null,
    shared: null,
    entries: [],
    problem: null,

    createEmpty: (container, mode, biome) => {
      const seed = 1 + Math.floor(Math.random() * 1e9)
      start(build(freeName('Mi terrario', projectStore.list()), 'new', createEmptyDesign(container, seed, biome), YOUNG_PLANT_SIZE, true, mode))
    },
    openDemo: (biome = 'tropical') => start(buildDemo(biome, projectStore.list())),

    open: (id) => {
      if (!settle()) {
        blocked()
        return false
      }
      const result = projectStore.read(id)
      if (!result?.ok) {
        set({ problem: result ? UNREADABLE[result.reason] : 'Este proyecto ya no existe.' })
        return false
      }
      enter(result.project)
      if (result.ecoReset) useEditor.getState().notify(ECO_RESET)
      return true
    },

    goHome: (discard = false) => {
      if (!discard && !settle()) {
        blocked()
        return
      }
      set({ screen: 'welcome', current: null, status: 'saved', failure: null, savedAt: null, problem: null })
      set({ shared: null })
      showcase()
    },

    save: () => {
      const { current } = get()
      if (!current) return false
      const minutes = getEco().minutes
      const result = projectStore.save(snapshotProject(current))
      if (!result.ok) {
        set({ status: 'failed', failure: result.reason })
        return false
      }
      savedMinutes = minutes
      set({ status: 'saved', failure: null, savedAt: Date.now(), current: { ...current, revision: result.revision } })
      return true
    },

    saveAsCopy: () => {
      const { current } = get()
      if (!current) return
      const name = freeName(copyName(studio().projectName), projectStore.list())
      set({ current: { ...current, id: crypto.randomUUID(), revision: 0, createdAt: Date.now() } })
      studio().rename(name)
      if (get().save()) projectStore.rememberLast(get().current!.id)
    },

    refreshEntries: () => {
      if (get().current && get().failure !== 'conflict') get().save()
      set({ entries: projectStore.list(), problem: null })
    },

    refreshThumbnail: () => {
      const { current } = get()
      if (!current) return true
      const thumbnail = takeThumbnail?.()
      if (!thumbnail) return false
      if (thumbnail === current.thumbnail) return true
      set({ current: { ...current, thumbnail } })
      if (get().failure !== 'conflict') get().save()
      set({ entries: projectStore.list() })
      return true
    },

    duplicate: (id) => {
      const result = projectStore.read(id)
      if (!result?.ok) {
        set({ problem: result ? UNREADABLE[result.reason] : 'Este proyecto ya no existe.' })
        return
      }
      const now = Date.now()
      const saved = projectStore.save({ ...result.project, id: crypto.randomUUID(), name: freeName(copyName(result.project.name), get().entries), revision: 0, createdAt: now, updatedAt: now })
      set({ entries: projectStore.list(), problem: !saved.ok ? `No se ha podido duplicar. ${FAILURE_TEXT[saved.reason]}` : result.ecoReset ? 'La copia conserva el terrario, pero su ecosistema empieza de nuevo: el estado guardado estaba dañado.' : null })
    },

    exportFile: (id) => {
      // Del abierto se exporta lo que hay en pantalla, aunque el navegador no haya podido guardarlo.
      if (id === get().current?.id) return { name: studio().projectName, content: serializeProject(snapshotProject(get().current!)) }
      const result = projectStore.read(id)
      if (result?.ok) return { name: result.project.name, content: serializeProject(result.project) }
      set({ problem: result ? UNREADABLE[result.reason] : 'Este proyecto ya no existe.' })
      return null
    },

    importFile: async (file) => {
      if (file.size > MAX_FILE_BYTES) {
        set({ problem: 'El archivo es demasiado grande para ser un proyecto de DIORAMA.' })
        return false
      }
      let source: string
      try {
        source = await file.text()
      } catch {
        set({ problem: 'No se ha podido leer el archivo.' })
        return false
      }
      const result = parseProject(source)
      if (!result.ok) {
        set({ problem: result.reason === 'newer' ? UNREADABLE.newer : 'El archivo no es un proyecto de DIORAMA o está dañado.' })
        return false
      }
      if (!settle()) {
        blocked()
        return false
      }
      const now = Date.now()
      const name = result.project.name.trim().slice(0, MAX_NAME) || 'Terrario'
      const project: Project = { ...result.project, id: crypto.randomUUID(), revision: 0, createdAt: now, updatedAt: now, name: freeName(name, projectStore.list()) }
      const saved = projectStore.save(project)
      if (!saved.ok) {
        set({ problem: `No se ha podido añadir el proyecto. ${FAILURE_TEXT[saved.reason]}` })
        return false
      }
      enter({ ...project, revision: saved.revision })
      if (result.ecoReset) useEditor.getState().notify(ECO_RESET)
      return true
    },

    shareLink: async (id) => {
      let project: Pick<Project, 'name' | 'mode' | 'design' | 'plantSize' | 'eco'> | null = null
      if (id === get().current?.id) {
        const { projectName: name, mode, design } = studio()
        project = { name, mode, design, plantSize: get().current!.plantSize, eco: getEco() }
      } else {
        const result = projectStore.read(id)
        if (result?.ok) project = result.project
      }
      if (!project) {
        set({ problem: 'No se ha podido leer el proyecto para compartirlo.' })
        return null
      }
      try {
        return location.href.split('#')[0] + await packTerrarium(shareable(project.name, project.mode, project.design, project.plantSize, project.eco))
      } catch {
        set({ problem: 'Este navegador no puede crear el enlace. Descarga el proyecto como archivo y envíalo.' })
        return null
      }
    },

    receive: async (hash) => {
      if (!hash.startsWith(SHARE_KEY)) return
      let shared: SharedTerrarium | null = null
      try {
        shared = await unpackTerrarium(hash)
      } catch {
        // Se explica más abajo.
      }
      // Fuera de la barra de direcciones: recargar no debe volver a ofrecerlo.
      window.history.replaceState(null, '', location.href.split('#')[0])
      if (get().screen === 'studio') {
        get().goHome()
        if (get().screen === 'studio') {
          useEditor.getState().notify('No se ha abierto el enlace: antes hay que poder guardar este proyecto.')
          return
        }
      }
      if (!shared) {
        set({ problem: 'El enlace está incompleto o no es de DIORAMA. Pide que te lo envíen otra vez.' })
        return
      }
      set({ shared, problem: null })
      showcase()
    },

    openShared: () => {
      const { shared } = get()
      if (!shared) return
      set({ shared: null })
      start(buildShared(shared, projectStore.list()))
    },

    rename: (id, typed) => {
      const name = typed.trim().slice(0, MAX_NAME)
      if (!name) return
      if (id === get().current?.id) {
        if (name === studio().projectName) return
        studio().rename(name)
        if (get().failure !== 'conflict') get().save()
      } else {
        const saved = projectStore.rename(id, name)
        if (get().screen === 'welcome') showcase()
        if (!saved.ok) set({ problem: `No se ha podido cambiar el nombre. ${FAILURE_TEXT[saved.reason]}` })
      }
      set({ entries: projectStore.list() })
    },

    remove: (id) => {
      if (!projectStore.remove(id)) {
        set({ problem: 'No se ha podido eliminar el proyecto.' })
        return
      }
      if (id === get().current?.id) {
        // Se suelta antes de volver al inicio: guardarlo ahora lo resucitaría.
        set({ current: null })
        get().goHome()
      } else if (get().screen === 'welcome') showcase()
      set({ entries: projectStore.list(), problem: null })
    },

    restart: () => {
      const { current } = get()
      if (!current) return
      const { design, projectName, speed, paused, mode, viewHour } = studio()
      studio().load({
        name: projectName, design, mode, viewHour, clock: { speed, paused, queuedMinutes: 0 },
        eco: firstDay(design, current.plantSize, current.start),
      })
      useEditor.getState().reset()
      get().save()
    },
  }
})

/** La copia de una copia no encadena sufijos: «X (copia)» da «X (copia) 2». */
const copyName = (name: string) => `${name.replace(/ \(copia\)( \d+)?$/, '').slice(0, MAX_NAME - 12)} (copia)`

/** Prepara el inicio: detrás se ve el último proyecto, o la demostración si no hay ninguno. */
export function showcase(): void {
  const { shared } = useProjects.getState()
  if (shared) {
    // Mientras hay un terrario por abrir, es el que se ve.
    studio().load(buildShared(shared))
    useProjects.setState({ resumable: null, hasProjects: !projectStore.isEmpty })
    useEditor.getState().reset()
    return
  }
  const last = projectStore.lastId()
  const result = last === null ? null : projectStore.read(last)
  const project = result?.ok ? result.project : projectStore.list().find((e) => e.project)?.project
  if (project) {
    studio().load(project)
    useProjects.setState({ resumable: { id: project.id, name: project.name, day: Math.floor(project.eco.minutes / 1440) + 1, thumbnail: project.thumbnail } })
  } else {
    studio().load(buildDemo('tropical'))
    useProjects.setState({ resumable: null })
  }
  useProjects.setState({ hasProjects: !projectStore.isEmpty })
  useEditor.getState().reset()
}

/**
 * Guarda solo cuando hace falta: poco después de cada edición, cada diez segundos si el tiempo avanza y al
 * ocultar o cerrar la página. Devuelve la función de parada.
 */
export function startAutosave(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  let changes = studio().changes
  const store = useProjects.getState
  /** Si otra pestaña manda sobre el proyecto, insistir no sirve: decide el usuario. */
  const flush = () => {
    clearTimeout(timer)
    const { current, status, failure, save } = store()
    if (!current || failure === 'conflict') return
    if (status !== 'saved' || getEco().minutes !== savedMinutes) save()
  }
  const unsubscribe = useStudio.subscribe((s) => {
    if (s.changes === changes) return
    changes = s.changes
    if (store().status === 'saved') useProjects.setState({ status: 'dirty' })
    clearTimeout(timer)
    timer = setTimeout(flush, EDIT_DELAY_MS)
  })
  const interval = setInterval(flush, EVOLUTION_INTERVAL_MS)
  const onHide = () => document.visibilityState === 'hidden' && flush()
  document.addEventListener('visibilitychange', onHide)
  const onLeave = () => {
    commitTyping()
    flush()
  }
  window.addEventListener('pagehide', onLeave)
  return () => {
    flush()
    unsubscribe()
    clearInterval(interval)
    document.removeEventListener('visibilitychange', onHide)
    window.removeEventListener('pagehide', onLeave)
  }
}
