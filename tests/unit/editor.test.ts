import { beforeEach, describe, expect, it } from 'vitest'
import { CONTAINERS } from '@/domain/containers'
import { createDemoDesign } from '@/domain/demo'
import { placementProblem } from '@/domain/placement'
import { createEmptyDesign } from '@/domain/starter'
import { surfaceHeight } from '@/domain/terrain'
import type { WaterElement } from '@/domain/types'
import { soilMoistureAt } from '@/ecology'
import { nextGesture, useEditor, WATERING_RADIUS } from '@/state/editor'
import { DesignHistory } from '@/state/history'
import { getEco, useStudio } from '@/state/studio'
import { design, plant, rock } from './ecology/helpers'

const studio = () => useStudio.getState()
const editor = () => useEditor.getState()

describe('historial', () => {
  const [a, b, c] = [design(), design(), design()]
  it('une los cambios seguidos de una misma propiedad y separa los demás', () => {
    const h = new DesignHistory()
    h.record(a, 'escala', 0)
    h.record(b, 'escala', 300)
    h.record(c, 'escala', 2000)
    expect(h.undo(c)?.design).toEqual(c)
    expect(h.undo(c)?.design).toEqual(a)
    expect(h.undo(c)).toBeNull()
  })
  it('una edición nueva descarta lo que se podía rehacer', () => {
    const h = new DesignHistory()
    h.record(a, null, 0)
    h.undo(b)
    expect(h.canRedo).toBe(true)
    h.record(a, null, 1)
    expect(h.canRedo).toBe(false)
  })
})

describe('editor', () => {
  beforeEach(() => {
    editor().select(null)
    studio().setDesign(design([rock('r', 0, 0, 0.8), plant('f', 'fern', 0.8, 0.2)]))
  })
  const find = (id: string) => studio().design.elements.find((e) => e.id === id)!

  it('coloca, encadena ejemplares y rechaza sitios ocupados', () => {
    editor().startPlacing('fittonia')
    editor().hover(-0.7, 0.3)
    editor().commitDraft()
    expect(studio().design.elements).toHaveLength(3)
    // El siguiente nace encima del anterior: no cabe hasta moverlo.
    editor().commitDraft()
    expect(studio().design.elements).toHaveLength(3)
    expect(editor().notice?.text).toContain('fittonia')
    editor().hover(-0.3, 0.7)
    editor().commitDraft()
    expect(studio().design.elements).toHaveLength(4)
  })

  it('recién colocado algo no hay problema que enseñar hasta que se mueve el siguiente', () => {
    editor().startPlacing('fittonia')
    editor().hover(-0.7, 0.3)
    editor().commitDraft()
    expect(editor().planted).toBe(studio().design.elements.at(-1)!.id)
    expect(editor().draft?.problem).toBeNull()
    // Ni cambiar otra cosa ni el temblor del ratón lo traen de vuelta.
    studio().setEnvironment({ ventilation: 0.3 })
    editor().glide(-0.69, 0.3)
    expect(editor()).toMatchObject({ planted: expect.any(String), draft: { problem: null } })
    editor().glide(-0.3, 0.7)
    expect(editor()).toMatchObject({ planted: null, draft: { problem: null } })
    editor().hover(-0.7, 0.3)
    expect(editor().draft?.problem?.reason).toBe('overlap')
  })

  it('deshacer lo recién colocado deja el sitio listo para otro', () => {
    editor().startPlacing('fittonia')
    editor().hover(-0.7, 0.3)
    editor().commitDraft()
    studio().undo()
    expect(editor()).toMatchObject({ planted: null, draft: { problem: null } })
  })

  it('el aviso de que algo no cabe se va al cambiar el diseño; los demás, no', () => {
    studio().setDesign(createEmptyDesign('dome', 5))
    editor().startPlacing('fern')
    editor().commitDraft()
    expect(editor().notice).toMatchObject({ tone: 'problem', text: expect.stringContaining('sustrato') })
    editor().setSubstrate([{ material: 'soil', thickness: 0.5 }])
    expect(editor().notice).toBeNull()
    editor().notify('Otra cosa.')
    editor().setSubstrate([{ material: 'soil', thickness: 0.6 }])
    expect(editor().notice?.text).toBe('Otra cosa.')
  })

  it('una transformación imposible no cambia nada y lo explica', () => {
    editor().select('r')
    editor().transform({ x: 1.6 })
    expect(find('r').x).toBe(0)
    expect(editor().notice?.text).toContain('cristal')
  })

  it('un arrastre con pausas se deshace de una vez', () => {
    editor().select('r')
    const gesture = nextGesture()
    for (const scale of [0.7, 0.6, 0.5]) editor().transform({ scale }, gesture)
    studio().undo()
    expect(find('r').scale).toBe(0.8)
    studio().redo()
    expect(find('r').scale).toBe(0.5)
  })

  it('deshacer una eliminación devuelve la planta con su tamaño y su salud', () => {
    Object.assign(getEco().plants.f!, { size: 0.83, health: 0.61 })
    editor().select('f')
    editor().remove()
    expect(getEco().plants.f).toBeUndefined()
    expect(editor().selectedId).toBeNull()
    studio().undo()
    expect(getEco().plants.f).toMatchObject({ size: 0.83, health: 0.61 })
  })

  it('duplica en un hueco libre y selecciona la copia', () => {
    editor().select('r')
    editor().duplicate()
    const copy = find(editor().selectedId!)
    expect(copy.id).not.toBe('r')
    expect(placementProblem(studio().design, copy)).toBeNull()
  })

  it('deshacer no mueve los mandos del ambiente', () => {
    editor().select('r')
    editor().remove()
    studio().setEnvironment({ ventilation: 0.42 })
    studio().undo()
    expect(find('r')).toBeDefined()
    expect(studio().design.environment.ventilation).toBe(0.42)
  })

  it('un borrador se revisa si el diseño cambia debajo', () => {
    editor().select('r')
    editor().remove()
    editor().startPlacing('boulder')
    editor().hover(0, 0)
    expect(editor().draft?.problem).toBeNull()
    studio().undo()
    expect(editor().draft?.problem?.reason).toBe('overlap')
  })

  it('lo que ya no cabía se puede corregir, pero no sacar del recipiente', () => {
    studio().setDesign(design([plant('t', 'climber', 0.3, 0, 1.6)], {}, { container: 'box' }))
    getEco().plants.t!.size = 1
    editor().select('t')
    expect(placementProblem(studio().design, find('t'), getEco().plants.t)?.reason).toBe('too-tall')
    for (let i = 0; i < 60; i++) editor().transform({ x: find('t').x + 0.2 })
    expect(find('t').x).toBeLessThan(CONTAINERS.box.footprint.shape === 'rect' ? CONTAINERS.box.footprint.halfX : 0)
    expect(editor().notice?.text).toContain('cristal')
    editor().transform({ scale: 1.2 })
    expect(find('t').scale).toBe(1.2)
  })

  it('soltar sin haber movido no gasta un paso ni borra lo que se podía rehacer', () => {
    editor().select('r')
    editor().transform({ scale: 0.6 })
    studio().undo()
    editor().beginDraft('r')
    editor().commitDraft()
    expect(editor().draft).toBeNull()
    expect(studio().canRedo).toBe(true)
  })

  it('mover, encoger o quitar una charca no deja hueco', () => {
    studio().setDesign(design())
    const before = studio().design.terrain.heights
    const gap = (heights: readonly number[]) => Math.max(...heights.map((h, i) => Math.abs(h - before[i]!)))
    editor().startPlacing('pond')
    editor().hover(-0.5, 0.1)
    editor().commitDraft()
    const { id } = studio().design.elements[0]!
    editor().select(id)
    expect(gap(studio().design.terrain.heights)).toBeGreaterThan(0.05)
    const placed = studio().design.terrain.heights
    editor().transform({ rotation: [0, 1, 0] })
    expect(studio().design.terrain.heights).toEqual(placed)

    editor().beginDraft(id)
    editor().hover(0.6, 0)
    editor().commitDraft()
    const { terrain } = studio().design
    const old = Math.round(((-0.5 + terrain.halfExtent) / (2 * terrain.halfExtent)) * (terrain.size - 1))
    const row = Math.round(((0.1 + terrain.halfExtent) / (2 * terrain.halfExtent)) * (terrain.size - 1))
    expect(terrain.heights[row * terrain.size + old]).toBeCloseTo(before[row * terrain.size + old]!, 9)

    editor().transform({ scale: 0.5 }, nextGesture())
    editor().transform({ scale: 0.2 }, nextGesture())
    editor().remove()
    expect(gap(studio().design.terrain.heights)).toBeLessThan(1e-9)
  })

  it('tocar otra cosa no cambia el terreno, y quitar una charca no ciega la de al lado', () => {
    studio().setDesign(createDemoDesign())
    const { terrain, elements } = studio().design
    const stone = elements.find((e) => e.category === 'rock')!
    editor().select(stone.id)
    editor().remove()
    expect(studio().design.terrain).toBe(terrain)

    studio().setDesign(design())
    for (const x of [-0.35, 0.35]) {
      editor().startPlacing('pond')
      editor().hover(x, 0)
      editor().commitDraft()
    }
    expect(studio().design.elements).toHaveLength(2)
    const [first, second] = studio().design.elements as [WaterElement, WaterElement]
    const depth = () => surfaceHeight(studio().design, second.x + second.scale, 0) - surfaceHeight(studio().design, second.x, 0)
    const deep = depth()
    editor().select(first.id)
    editor().remove()
    expect(depth()).toBeGreaterThan(deep * 0.75)
  })

  it('en un arrastre junto a otra charca, la vecina apunta solo lo que de verdad se excavó', () => {
    studio().setDesign(design())
    const before = studio().design.terrain.heights
    // Las muy pequeñas se vuelven a ahondar en cuanto cambia el terreno que comparten.
    for (const [x, scale] of [[0.3, 0.15], [-0.05, 0.32]] as const) {
      editor().startPlacing('pond')
      editor().patchDraft({ scale })
      editor().hover(x, 0)
      editor().commitDraft()
    }
    const [still, moving] = studio().design.elements as [WaterElement, WaterElement]
    editor().select(moving.id)
    const gesture = nextGesture()
    for (const x of [-0.1, -0.2, -0.3, -0.4, -0.5]) editor().transform({ x }, gesture)
    editor().remove()
    editor().select(still.id)
    editor().remove()
    expect(Math.max(...studio().design.terrain.heights.map((h, i) => Math.abs(h - before[i]!)))).toBeLessThan(1e-9)
  })

  it.each([0.24, 0.7])('agrandar una charca y volver no estropea el terreno (sustrato de %s dm)', (thickness) => {
    studio().setDesign(design([], {}, { substrate: [{ material: 'soil', thickness }] }))
    editor().startPlacing('pond')
    editor().commitDraft()
    const { id } = studio().design.elements[0]!
    editor().select(id)
    const { terrain } = studio().design
    const gesture = nextGesture()
    for (const scale of [0.35, 0.45, 0.55, 0.6, 0.5, 0.4, find(id).scale]) editor().transform({ scale }, gesture)
    editor().transform({ scale: 0.32 }, gesture)
    const small = studio().design.terrain
    studio().undo()
    expect(studio().design.terrain).toEqual(terrain)
    editor().transform({ scale: 0.32 }, nextGesture())
    expect(small).toEqual(studio().design.terrain)
  })

  it('sin sustrato no se modela, y cambiar de recipiente conserva el relieve inicial', () => {
    studio().setDesign(createEmptyDesign('dome', 5))
    const { terrain } = studio().design
    editor().setTool({ kind: 'sculpt', direction: 1, radius: 0.4 })
    editor().sculpt(0, 0, 0.5, nextGesture())
    expect(studio().design.terrain).toBe(terrain)
    editor().setContainer('box')
    const { heights } = studio().design.terrain
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.03)
  })
})

describe('riego en un punto', () => {
  beforeEach(() => {
    editor().reset()
    studio().setDesign(design([]))
  })
  it('moja donde se apunta y deja igual lo que queda lejos', () => {
    const moisture = (x: number) => soilMoistureAt(getEco(), studio().design, x, 0, WATERING_RADIUS)
    editor().setTool({ kind: 'water' })
    editor().aimAt(0.8, 0)
    const [near, far] = [moisture(0.8), moisture(-0.8)]
    editor().water()
    expect(moisture(0.8)).toBeGreaterThan(near)
    expect(moisture(-0.8)).toBe(far)
    expect(getEco().events.at(-1)).toMatchObject({ kind: 'watering', data: { liters: 0.02 } })
    expect(editor().pour!.from).toBeCloseTo(near, 12)
    expect(editor().pour!.to).toBeCloseTo(moisture(0.8), 12)
  })
  it('no apunta fuera del recipiente, y cada forma de regar recuerda su cantidad', () => {
    editor().setTool({ kind: 'water' })
    editor().aimAt(9, 0)
    expect(editor().aim).toEqual({ x: 0, z: 0 })
    editor().setDose(0.04)
    editor().setTool({ kind: 'select' })
    expect(editor()).toMatchObject({ aim: null, dose: { all: 0.1, spot: 0.04 } })
  })
  it('en la esfera llega hasta el borde del suelo, donde el cristal es más ancho', () => {
    studio().setDesign(design([], {}, { container: 'sphere', substrate: [{ material: 'soil', thickness: 0.5 }] }))
    editor().setTool({ kind: 'water' })
    expect(editor().aimAt(1.4, 0)).toBe(true)
    expect(editor().aim).toEqual({ x: 1.4, z: 0 })
    expect(editor().aimAt(1.7, 0)).toBe(false)
  })
  it('deshacer no deja el punto fuera del recipiente ni la herramienta sin suelo', () => {
    studio().setDesign(design([], {}, { container: 'cylinder' }))
    editor().setContainer('box')
    editor().setTool({ kind: 'water' })
    editor().aimAt(2, 0)
    studio().undo()
    expect(editor().aim).toEqual({ x: 0, z: 0 })
    editor().setSubstrate([])
    expect(editor()).toMatchObject({ aim: null, tool: { kind: 'select' } })
  })
  it('se suelta al pasar al modo creativo o al elegir otra cosa', () => {
    editor().setTool({ kind: 'water' })
    studio().setMode('creative')
    expect(editor()).toMatchObject({ aim: null, tool: { kind: 'select' } })
    studio().setMode('ecosystem')
    editor().setTool({ kind: 'water' })
    editor().startPlacing('fern')
    expect(editor().aim).toBeNull()
  })
})

describe('lo que se acaba de soltar', () => {
  it('sigue apuntado hasta que se ve, y deshacer lo olvida', () => {
    studio().setDesign(createDemoDesign('tropical'))
    editor().reset()
    editor().startPlacing('fern')
    const { id } = editor().draft!.element
    editor().commitDraft()
    expect(editor().landing?.id).toBe(id)
    editor().land()
    expect(editor().landing).toBeNull()
    editor().cancelDraft()

    editor().startPlacing('fern')
    editor().commitDraft()
    expect(editor().landing).not.toBeNull()
    studio().undo()
    expect(editor().landing).toBeNull()
  })
})
