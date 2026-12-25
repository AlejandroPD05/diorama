import { beforeEach, describe, expect, it } from 'vitest'
import { createDemoDesign, DEMO_PLANT_SIZE } from '@/domain/demo'
import { changeContainer, maxRelief } from '@/domain/placement'
import { digPond, fillPonds, removePond } from '@/domain/ponds'
import { createEmptyDesign } from '@/domain/starter'
import { createTerrain, minRelief, reliefAt, sculptTerrain, surfaceHeight } from '@/domain/terrain'
import type { DioramaDesign, WaterElement } from '@/domain/types'
import { createEcoState } from '@/ecology'
import { parseProject, PROJECT_VERSION, serializeProject } from '@/persistence/project'
import { packTerrarium, shareable, unpackTerrarium } from '@/persistence/share'
import { nextGesture, useEditor } from '@/state/editor'
import { useStudio } from '@/state/studio'
import { design, pond } from './ecology/helpers'

const studio = () => useStudio.getState()
const editor = () => useEditor.getState()
const ponds = (d: DioramaDesign = studio().design) => d.elements.filter((e) => e.category === 'water') as WaterElement[]
const heights = () => studio().design.terrain.heights
const relief = (x: number, z = 0) => reliefAt(studio().design.terrain, x, z)
const gap = (a: readonly number[], b: readonly number[]) => Math.max(...a.map((h, i) => Math.abs(h - b[i]!)))
const soil = (thickness: number) => [{ material: 'soil' as const, thickness }]
const old = (d: DioramaDesign): DioramaDesign => ({ ...d, elements: d.elements.map((e) => ({ ...e, dug: undefined }) as WaterElement) })

function place(x: number, scale: number, z = 0): WaterElement {
  const { length } = ponds()
  editor().startPlacing('pond')
  editor().patchDraft({ scale })
  editor().hover(x, z)
  editor().commitDraft()
  expect(ponds()).toHaveLength(length + 1)
  return ponds().at(-1)!
}
function remove(id: string) {
  editor().select(id)
  editor().remove()
}
function brush(x: number, direction: 1 | -1, steps: number, radius: number, until = Infinity) {
  editor().setTool({ kind: 'sculpt', direction, radius })
  const gesture = nextGesture()
  for (let i = 0; i < steps && relief(x) < until; i++) editor().sculpt(x, 0, 0.005, gesture)
  editor().select(null)
}
const project = (d: DioramaDesign) => serializeProject({
  format: 'diorama', version: PROJECT_VERSION, id: 'p', name: 'x', createdAt: 1, updatedAt: 2, revision: 0, origin: 'new', plantSize: DEMO_PLANT_SIZE, mode: 'ecosystem', viewHour: 12,
  clock: { speed: 1, paused: true, queuedMinutes: 0 }, design: d, eco: createEcoState(d),
} as never)

describe('el vaso de una charca', () => {
  beforeEach(() => {
    editor().select(null)
    studio().setDesign(design())
  })

  it('tiene hondura sin perforar la base y excavar dos veces no cambia nada', () => {
    const d = design([pond('p', 0.3, 0.2, 0.4)])
    const dug = digPond(d, 'p')
    expect(surfaceHeight(dug, 0.3, 0.2)).toBeLessThan(surfaceHeight(dug, 0.75, 0.2) - 0.1)
    expect(Math.min(...dug.terrain.heights)).toBeGreaterThanOrEqual(minRelief(d))
    expect(digPond(dug, 'p')).toBe(dug)
  })

  it('se rellena dejando el terreno que había, también sobre un hueco hecho a mano', () => {
    const terrain = sculptTerrain(createTerrain('dome', 3), 0.3, 0.2, 0.5, -0.12, -1, 1)
    const fresh = { ...pond('p', 0.3, 0.2, 0.4), dug: {} } as WaterElement
    const dug = digPond({ ...design([fresh]), terrain }, 'p')
    expect(gap(dug.terrain.heights, terrain.heights)).toBeGreaterThan(0.05)
    expect(gap(removePond(dug, 'p').terrain.heights, terrain.heights)).toBeLessThan(1e-9)
  })

  it('viaja con ella al cambiar de recipiente y no deja otro', () => {
    const dug = digPond({ ...design([pond('p', 0.5, 0.2, 0.4)]), terrain: createTerrain('dome', 3, 0) }, 'p')
    const { design: next } = changeContainer(dug, 'box', () => null)
    expect(Math.min(...next.terrain.heights)).toBeLessThan(-0.1)
    expect(Math.max(...fillPonds(next).heights.map(Math.abs))).toBeLessThan(1e-9)
  })

  it('en un proyecto antiguo, que no lo guarda, se rellena hasta la orilla', () => {
    const dug = digPond({ ...design([pond('p', 0.3, 0.2, 0.4)]), terrain: createTerrain('dome', 3, 0) }, 'p')
    expect(Math.abs(reliefAt(removePond(old(dug), 'p').terrain, 0.3, 0.2))).toBeLessThan(0.02)
  })

  it('en un proyecto antiguo, quitar la de al lado no pierde la cuenta de lo que ya estaba excavado', () => {
    const near = place(0, 0.2)
    const other = place(0.63, 0.5)
    studio().setDesign(old(studio().design))
    remove(other.id)
    remove(near.id)
    expect(relief(0)).toBeGreaterThan(-0.08)
  })

  it.each([0.06, 0.08, 0.12, 0.24, 0.68])('quitar todas las charcas devuelve el terreno exacto con %s dm de sustrato', (thickness) => {
    for (let seed = 1; seed < 6; seed++) {
      studio().setDesign({ ...createEmptyDesign('dome', seed), substrate: soil(thickness) })
      const before = heights()
      // Se pisan y, con poco sustrato, el fondo recorta lo que se puede excavar.
      place(-0.28, 0.3)
      place(0.28, 0.7)
      for (const { id } of ponds()) remove(id)
      expect(gap(heights(), before)).toBeLessThan(1e-9)
    }
  })

  it('con muy poco sustrato, el proyecto y su enlace se vuelven a abrir', async () => {
    for (const thickness of [0.04, 0.06, 0.08, 0.1]) for (let seed = 1; seed < 4; seed++) {
      studio().setDesign({ ...createEmptyDesign('dome', seed), substrate: soil(thickness) })
      place(-0.6, 0.32)
      const { design: d } = studio()
      const read = parseProject(project(d))
      expect(read.ok && read.project.design).toEqual(d)
      await expect(unpackTerrarium(await packTerrarium(shareable('x', 'ecosystem', d, DEMO_PLANT_SIZE, createEcoState(d))))).resolves.toBeTruthy()
    }
  })

  it('si no se puede leer se descarta, sin perder el proyecto', () => {
    const dug = digPond(design([pond('p', 0, 0, 0.4)]), 'p')
    for (const bad of [0.2, { 99999: 0.1 }, { 3: -1 }, { a: 1 }, [0.1, 'x'], null]) {
      const read = parseProject(project(dug).replace(JSON.stringify(ponds(dug)[0]!.dug), JSON.stringify(bad)))
      expect(read.ok && ponds(read.project.design)[0]!.dug).toBeUndefined()
      expect(read.ok).toBe(true)
    }
  })

  it('rellenarlo con el pincel y quitar la charca no deja un montículo', () => {
    let p = place(0, 0.32)
    brush(0, 1, 400, 0.43, -0.001)
    remove(p.id)
    expect(Math.max(...heights())).toBeLessThan(0.02)

    studio().setDesign(design())
    p = place(0, 0.7)
    brush(0, 1, 400, 1)
    remove(p.id)
    expect(Math.max(...heights())).toBeLessThanOrEqual(maxRelief(studio().design) + 1e-9)
  })

  it('quitar una charca lejana no toca lo modelado a mano en otra', () => {
    brush(-0.6, -1, 60, 0.45)
    place(-0.6, 0.32)
    const far = place(0.8, 0.2)
    brush(-0.6, 1, 400, 0.43, -0.15)
    const bottom = relief(-0.6)
    remove(far.id)
    expect(relief(-0.6)).toBe(bottom)
  })

  it('poner y quitar otra al lado de la de la demostración no altera el resto', () => {
    const demo = createDemoDesign()
    studio().setDesign({ ...demo, elements: demo.elements.filter((e) => e.category === 'water') })
    const [own] = ponds()
    const before = reliefAt(demo.terrain, own!.x, own!.z)
    const p = place(own!.x - 0.5, 0.45, own!.z)
    remove(p.id)
    expect(Math.abs(relief(own!.x, own!.z) - before)).toBeLessThan(0.1)
  })
})
