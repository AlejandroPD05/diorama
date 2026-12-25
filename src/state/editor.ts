import { create } from 'zustand'
import { catalogItem } from '@/domain/catalog'
import { footprintHalfExtent, isInside } from '@/domain/containers'
import { changeContainer, findFreeSpot, hasGround, isOutside, maxRelief, placementProblem, type PlacementProblem } from '@/domain/placement'
import { digPond, noteRaised, removePond } from '@/domain/ponds'
import { minRelief, sculptTerrain, surfaceHeight } from '@/domain/terrain'
import type { ContainerKind, DioramaDesign, DioramaElement, SubstrateLayer } from '@/domain/types'
import { canPrune, soilAfterWatering } from '@/ecology'
import { BALANCE_MILESTONES } from '@/ecology/params'
import { GESTURE } from './history'
import { isSkipping } from './skip'
import { getEco, useStudio } from './studio'

export type Tool =
  | { kind: 'select' }
  | { kind: 'place'; variant: DioramaElement['variant'] }
  | { kind: 'sculpt'; direction: 1 | -1; radius: number }
  | { kind: 'water' }

/** Elemento en vilo: el que se coloca por primera vez o el que se está moviendo. Aún no está en el diseño. */
export interface Draft {
  element: DioramaElement
  problem: PlacementProblem | null
}

export type ElementPatch = Partial<Pick<DioramaElement, 'x' | 'z' | 'yOffset' | 'rotation' | 'scale' | 'seed'>>

export const SCALE_RANGE: Record<DioramaElement['category'], readonly [number, number]> = {
  plant: [0.4, 1.6], moss: [0.4, 1.8], rock: [0.25, 1.8], wood: [0.35, 1.6], water: [0.15, 0.7],
}
const DEFAULT_SCALE: Partial<Record<DioramaElement['category'], number>> = { rock: 0.6, wood: 0.7, water: 0.32 }

/** ¿Cae el punto sobre el suelo, a su altura real? En la esfera el cristal se ensancha al subir. */
const onGround = (d: DioramaDesign, x: number, z: number) => isInside(d.container, x, Math.max(0, surfaceHeight(d, x, z)), z)

/** Zona que moja un riego en un punto (dm). */
export const WATERING_RADIUS = 0.35

const studio = () => useStudio.getState()
const growthOf = (id: string) => getEco().plants[id] ?? null
let gestures = 0
/** Identifica un arrastre completo para que se deshaga de una vez. */
export const nextGesture = () => ++gestures
const newSeed = () => 1 + Math.floor(Math.random() * 1e9)

function createElement(variant: DioramaElement['variant'], x: number, z: number): DioramaElement {
  const { category } = catalogItem(variant)
  return {
    id: crypto.randomUUID(), category, variant, x, z, yOffset: 0,
    rotation: [0, Math.random() * Math.PI * 2, 0], scale: DEFAULT_SCALE[category] ?? 1, seed: newSeed(),
  } as DioramaElement
}

const draftOf = (element: DioramaElement): Draft => ({ element, problem: placementProblem(studio().design, element, growthOf(element.id)) })

/** Inserta o sustituye un elemento. Una charca excava además su vaso y rellena el que tenía en `from`, el diseño del que parte el gesto. */
function withElement(design: DioramaDesign, element: DioramaElement, from = design): DioramaDesign {
  if (element.category !== 'water') return { ...design, elements: insert(design.elements, element) }
  // El terreno y lo que cada charca apunta de él van juntos: los dos salen del mismo diseño.
  const base = { ...design, terrain: from.terrain, elements: from.elements }
  const old = from.elements.find((e) => e.id === element.id)
  // Girarla no toca el terreno.
  if (old?.category === 'water' && old.x === element.x && old.z === element.z && old.scale === element.scale) {
    return { ...base, elements: insert(base.elements, { ...element, dug: old.dug }) }
  }
  const { terrain, elements } = removePond(base, element.id)
  // Conserva su puesto en la lista.
  const at = old ? from.elements.indexOf(old) : elements.length
  return digPond({ ...base, terrain, elements: elements.toSpliced(at, 0, { ...element, dug: {} }) }, element.id)
}

const insert = (elements: readonly DioramaElement[], element: DioramaElement) =>
  elements.some((e) => e.id === element.id) ? elements.map((e) => (e.id === element.id ? element : e)) : [...elements, element]

interface Spot { x: number; z: number }

/** Un problema impide algo o pide atención; lo demás solo informa. */
export type NoticeTone = 'info' | 'problem'

interface EditorState {
  tool: Tool
  selectedId: string | null
  draft: Draft | null
  /** Id de lo que se acaba de colocar. El siguiente ejemplar nace encima y calla su problema hasta que se mueve. */
  planted: string | null
  /** Lo que se acaba de soltar en su sitio. Sin tarjeta gráfica, el terrario tarda un momento en enseñarlo. */
  landing: DioramaElement | null
  /** Agua de cada riego (L): repartida por todo el suelo o en un punto. */
  dose: { all: number; spot: number }
  /** Dónde caerá el riego en un punto. */
  aim: Spot | null
  /** Último riego, para dibujarlo y contarlo: humedad del suelo, o de la zona regada, antes y después. */
  pour: (Spot & { radius: number; id: number; from: number; to: number }) | null
  /** Aviso breve para el usuario; `id` cambia aunque el texto se repita. */
  notice: { id: number; text: string; tone: NoticeTone; /** Trata de un sitio donde algo no cabía: sobra en cuanto cambia el diseño. */ place: boolean } | null
  setTool(tool: Tool): void
  startPlacing(variant: DioramaElement['variant']): void
  /** Mueve el borrador o, si no lo hay, empieza a mover el elemento seleccionado. */
  hover(x: number, z: number): void
  /** Como `hover`, para el puntero: mientras se aparta de lo recién colocado no hay nada que corregir. */
  glide(x: number, z: number): void
  patchDraft(patch: ElementPatch): void
  beginDraft(id: string): void
  commitDraft(): void
  cancelDraft(): void
  /** Lo soltado ya se ve en el terrario. */
  land(): void
  select(id: string | null): void
  /** Cambia la cantidad del riego que esté elegido. */
  setDose(liters: number): void
  /** Apunta el riego; fuera del recipiente no se mueve. */
  aimAt(x: number, z: number): boolean
  /** Riega todo el terrario o, con la herramienta de riego, el punto al que se apunta. */
  water(): void
  /** Cambia propiedades del seleccionado si el resultado cabe; si no, avisa y no toca nada. */
  transform(patch: ElementPatch, gesture?: number): void
  duplicate(): void
  /** Lleva plantas al tamaño indicado, o al mayor que quepa donde están. */
  grow(ids: readonly string[], size: number, key?: string): void
  /** Poda las que lo admitan. */
  prune(ids: readonly string[]): void
  remove(): void
  sculpt(x: number, z: number, amount: number, gesture: number): void
  setContainer(kind: ContainerKind): void
  setSubstrate(layers: SubstrateLayer[], key?: string): void
  /** Al cambiar de proyecto no queda nada a medias. */
  reset(): void
  notify(text: string, tone?: NoticeTone, place?: boolean): void
  dismissNotice(): void
}

export const useEditor = create<EditorState>()((set, get) => ({
  tool: { kind: 'select' },
  selectedId: null,
  draft: null,
  planted: null,
  landing: null,
  dose: { all: 0.1, spot: 0.02 },
  aim: null,
  pour: null,
  notice: null,

  setTool: (tool) => set({ tool, draft: null, planted: null, aim: tool.kind === 'water' ? { x: 0, z: 0 } : null, ...(tool.kind === 'select' ? {} : { selectedId: null }) }),

  startPlacing: (variant) => {
    const element = createElement(variant, 0, 0.25)
    // Empieza en un hueco libre: quien no usa ratón puede moverlo con las flechas desde ahí.
    const spot = findFreeSpot(studio().design, element) ?? element
    set({ tool: { kind: 'place', variant }, selectedId: null, aim: null, draft: draftOf(spot), planted: null })
  },

  hover: (x, z) => {
    const { draft } = get()
    if (draft) set({ draft: draftOf({ ...draft.element, x, z }), planted: null })
  },
  glide: (x, z) => {
    const { draft, planted, hover } = get()
    if (draft && planted) {
      const { problem } = draftOf({ ...draft.element, x, z })
      if (problem?.reason === 'overlap' && problem.with.id === planted) return
    }
    hover(x, z)
  },
  patchDraft: (patch) => {
    const { draft } = get()
    if (draft) set({ draft: draftOf({ ...draft.element, ...patch }), planted: null })
  },
  beginDraft: (id) => {
    const element = studio().design.elements.find((e) => e.id === id)
    if (element) set({ draft: draftOf(element), planted: null })
  },

  commitDraft: () => {
    const { draft, tool } = get()
    if (!draft) return
    // Un arrastre que no llega a mover nada no es una edición.
    const before = studio().design.elements.find((e) => e.id === draft.element.id)
    if (before && before.x === draft.element.x && before.z === draft.element.z && before.scale === draft.element.scale) {
      set({ draft: null })
      return
    }
    const current = draftOf(draft.element)
    if (current.problem) {
      get().notify(describeProblem(current.problem), 'problem', true)
      if (tool.kind !== 'place') set({ draft: null })
      return
    }
    studio().edit(withElement(studio().design, draft.element))
    set({ landing: draft.element })
    if (tool.kind === 'place') {
      // Sigue plantando: cada ejemplar sale con otra forma y otro giro.
      const next = createElement(tool.variant, draft.element.x, draft.element.z)
      set({ draft: { element: { ...next, scale: draft.element.scale }, problem: null }, planted: draft.element.id })
    } else set({ draft: null })
  },
  cancelDraft: () => get().setTool({ kind: 'select' }),
  land: () => {
    if (get().landing) set({ landing: null })
  },

  select: (selectedId) => set({ selectedId, draft: null, planted: null, aim: null, tool: { kind: 'select' } }),

  setDose: (liters) => set((s) => ({ dose: { ...s.dose, [s.aim ? 'spot' : 'all']: liters } })),
  aimAt: (x, z) => {
    if (!get().aim || !onGround(studio().design, x, z)) return false
    set({ aim: { x, z } })
    return true
  },
  water: () => {
    const { aim, dose, pour } = get()
    const liters = aim ? dose.spot : dose.all
    const { design, act } = studio()
    const spot = aim ? { ...aim, radius: WATERING_RADIUS } : undefined
    const soil = () => soilAfterWatering(getEco(), design, 0, spot)
    const from = soil()
    act({ type: 'water', liters, ...spot })
    set({ pour: { ...(spot ?? { x: 0, z: 0, radius: footprintHalfExtent(design.container) }), id: (pour?.id ?? 0) + 1, from, to: soil() } })
  },

  transform: (patch, gesture) => {
    const id = get().selectedId
    const { design, edit } = studio()
    const element = design.elements.find((e) => e.id === id)
    if (!element) return
    const next = { ...element, ...patch } as DioramaElement
    const problem = placementProblem(design, next, growthOf(element.id))
    // Si ya estaba mal situado (por ejemplo tras cambiar capas), se permite cualquier corrección.
    // Salvo alejarlo más por fuera del cristal.
    const escapes = isOutside(design, next) && !(isOutside(design, element) && Math.hypot(next.x, next.z) <= Math.hypot(element.x, element.z))
    if (problem && (escapes || !placementProblem(design, element, growthOf(element.id)))) {
      get().notify(describeProblem(escapes ? { reason: 'outside' } : problem))
      return
    }
    const key = gesture === undefined ? `${id}:${Object.keys(patch).join()}` : `${GESTURE}${gesture}`
    // Cada paso intermedio excava desde el relieve inicial: ir y volver no deja huella.
    edit(withElement(design, next, studio().stepBase(key)), key)
  },

  duplicate: () => {
    const { design, edit } = studio()
    const element = design.elements.find((e) => e.id === get().selectedId)
    if (!element) return
    const copy = { ...element, id: crypto.randomUUID(), seed: newSeed() }
    const spot = findFreeSpot(design, copy)
    if (!spot) {
      get().notify('No queda sitio para otra copia.')
      return
    }
    edit(withElement(design, spot))
    set({ selectedId: spot.id })
  },
  grow: (ids, size, key) => {
    const { design, shape } = studio()
    const sizes: Record<string, number> = {}
    let trimmed = 0
    for (const id of ids) {
      const element = design.elements.find((e) => e.id === id)
      const plant = getEco().plants[id]
      if (!element || !plant?.alive) continue
      const fits = (s: number) => placementProblem(design, element, { size: s, spread: plant.spread })?.reason !== 'too-tall'
      let next = size
      // Encoger siempre se puede, aunque siga sin caber.
      while (next > plant.size && !fits(next)) next = Math.max(plant.size, next - 0.02)
      if (next < size) trimmed++
      if (next !== plant.size) sizes[id] = next
    }
    if (Object.keys(sizes).length) shape({ type: 'grow', sizes }, key)
    if (trimmed) get().notify(ids.length === 1 ? 'No puede crecer más: daría con el cristal.' : `${trimmed} ${trimmed === 1 ? 'planta se queda' : 'plantas se quedan'} en el tamaño que cabe bajo el cristal.`)
  },
  prune: (ids) => {
    const pruned = ids.filter((id) => getEco().plants[id] && canPrune(getEco().plants[id]!))
    if (!pruned.length) return
    studio().shape({ type: 'prune', ids: pruned })
    get().notify(`${pruned.length === 1 ? 'Planta podada' : `${pruned.length} plantas podadas`}. Lo cortado abona el suelo.`, 'info')
  },
  remove: () => {
    const { design, edit } = studio()
    const id = get().selectedId
    const element = design.elements.find((e) => e.id === id)
    if (!element) return
    edit(element.category === 'water' ? removePond(design, element.id) : { ...design, elements: design.elements.filter((e) => e !== element) })
    set({ selectedId: null, draft: null })
  },

  sculpt: (x, z, amount, gesture) => {
    const { tool } = get()
    const { design, edit } = studio()
    if (tool.kind !== 'sculpt' || !hasGround(design)) return
    const terrain = sculptTerrain(design.terrain, x, z, tool.radius, amount * tool.direction, minRelief(design), maxRelief(design))
    edit({ ...design, terrain, elements: noteRaised(design.elements, design.terrain, terrain) }, `${GESTURE}${gesture}`)
  },

  setContainer: (kind) => {
    const { design, edit } = studio()
    const { design: next, dropped } = changeContainer(design, kind, growthOf)
    edit(next)
    get().select(null)
    if (dropped.length) {
      const names = [...new Set(dropped.map((e) => catalogItem(e.variant).name.toLowerCase()))].join(', ')
      get().notify(`No caben ${dropped.length} ${dropped.length === 1 ? 'elemento' : 'elementos'} (${names}). Deshacer los recupera.`)
    }
  },
  setSubstrate: (substrate, key) => studio().edit({ ...studio().design, substrate }, key),

  reset: () => set({ tool: { kind: 'select' }, selectedId: null, draft: null, planted: null, landing: null, aim: null, pour: null, notice: null }),
  notify: (text, tone = 'problem', place = false) => set((s) => ({ notice: { id: (s.notice?.id ?? 0) + 1, text, tone, place } })),
  dismissNotice: () => set({ notice: null }),
}))

type Studio = ReturnType<typeof studio>

/** Con la última planta el reloj se detiene (studio.ts): hay que decir por qué. */
function announceEnd(now: Studio, before: Studio) {
  if (now.snapshot === before.snapshot || now.epoch !== before.epoch || now.design !== before.design || isSkipping()) return
  if (before.snapshot.summary.aliveCount > 0 && now.snapshot.summary.aliveCount === 0) useEditor.getState().notify('Ha muerto la última planta y el tiempo queda en pausa. El panel Ecosistema explica por qué.')
}

/** Avisa al cumplirse una marca de equilibrio. Durante un avance de días lo cuenta su resumen. */
function announceMilestone(now: Studio, before: Studio) {
  if (now.snapshot === before.snapshot || now.epoch !== before.epoch || isSkipping()) return
  const days = BALANCE_MILESTONES.findLast((d) => before.snapshot.balance.hours < d * 24 && now.snapshot.balance.hours >= d * 24)
  if (days) useEditor.getState().notify(`${days} días en equilibrio. Tu terrario se vale solo.`, 'info')
}

// Lo que se deshace puede llevarse por delante el elemento seleccionado o el que se está moviendo.
useStudio.subscribe((s, before) => {
  // En el modo creativo no se riega.
  if (s.mode === 'creative' && useEditor.getState().tool.kind === 'water') useEditor.getState().setTool({ kind: 'select' })
  announceMilestone(s, before)
  announceEnd(s, before)
  if (s.design === before.design) return
  const { selectedId, draft, planted, landing, tool, aim, notice } = useEditor.getState()
  if (landing && !s.design.elements.includes(landing)) useEditor.getState().land()
  if (notice?.place) useEditor.getState().dismissNotice()
  if (aim && !hasGround(s.design)) useEditor.getState().setTool({ kind: 'select' })
  else if (aim && !onGround(s.design, aim.x, aim.z)) useEditor.setState({ aim: { x: 0, z: 0 } })
  const exists = (id: string) => s.design.elements.some((e) => e.id === id)
  if (selectedId && !exists(selectedId)) useEditor.setState({ selectedId: null, ...(tool.kind === 'place' ? {} : { draft: null }) })
  else if (draft && !(planted && exists(planted))) useEditor.setState({ draft: draftOf(draft.element), planted: null })
})

export function describeProblem(p: PlacementProblem): string {
  switch (p.reason) {
    case 'outside': return 'Ahí tocaría el cristal. Acércalo al centro.'
    case 'too-tall': return 'No cabe a lo alto en ese punto.'
    case 'no-substrate': return 'Primero hace falta sustrato. Añade una capa desde la biblioteca.'
    case 'too-many-ponds': return 'Ya hay cuatro charcas, el máximo de este recipiente.'
    case 'overlap': return `Ese sitio lo ocupa otro elemento: ${catalogItem(p.with.variant).name.toLowerCase()}.`
  }
}
