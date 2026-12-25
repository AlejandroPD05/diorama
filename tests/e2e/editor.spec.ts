import { expect, test, type Page } from '@playwright/test'
import type { DioramaElement } from '../../src/domain/types'
import { at, clickAt, drag, open, type Dev } from './helpers'

const design = (page: Page) => page.evaluate(() => (window as unknown as Dev).__diorama.useStudio.getState().design)
const elements = async (page: Page) => (await design(page)).elements

/** Parte de un terreno llano con solo los elementos dados, para que nada tape a nada. */
async function stage(page: Page, list: Partial<DioramaElement>[] = []) {
  await page.evaluate((items) => {
    const s = (window as unknown as Dev).__diorama.useStudio.getState()
    s.setPaused(true)
    s.setDesign({
      ...s.design, terrain: { ...s.design.terrain, heights: s.design.terrain.heights.map(() => 0) },
      elements: items.map((e) => ({ yOffset: 0, rotation: [0, 0, 0], scale: 1, seed: 5, ...e })) as DioramaElement[],
    })
  }, list)
  await page.waitForTimeout(400)
}

const library = (page: Page) => page.getByRole('complementary', { name: 'Biblioteca' })
const boulder = { id: 'roca', category: 'rock', variant: 'boulder', x: 0, z: 0, scale: 0.8 } as const

test('colocar varias plantas donde se hace clic, y deshacer y rehacer', async ({ page }) => {
  const problems = await open(page)
  await stage(page)
  await library(page).getByRole('button', { name: 'Fittonia' }).click()
  await clickAt(page, -0.5, 0.3)
  await expect.poll(async () => (await elements(page)).length).toBe(1)
  await clickAt(page, 0.5, 0.3)
  await expect.poll(async () => (await elements(page)).length).toBe(2)
  const [first, second] = await elements(page)
  expect(first!.x).toBeCloseTo(-0.5, 1)
  expect(second!.x).toBeCloseTo(0.5, 1)
  expect(first!.seed).not.toBe(second!.seed)

  await page.keyboard.press('Escape')
  await expect(page.getByText('Pulsa el terreno')).toBeHidden()
  await page.keyboard.press('Control+z')
  expect(await elements(page)).toHaveLength(1)
  await page.keyboard.press('Control+Shift+z')
  expect(await elements(page)).toHaveLength(2)
  await page.getByRole('button', { name: 'Deshacer' }).click()
  expect(await elements(page)).toHaveLength(1)
  expect(problems).toEqual([])
})

test('plantar no enseña un error, tampoco al apartar un poco el ratón', async ({ page }) => {
  await open(page)
  await stage(page)
  await library(page).getByRole('button', { name: 'Helecho' }).click()
  await clickAt(page, 0, 0.3)
  await expect(page.getByText('Helecho plantado. Pulsa en otro sitio para poner más.')).toBeVisible()
  const p = await at(page, 0, 0.3)
  await page.mouse.move(p.x + 3, p.y)
  await page.waitForTimeout(200)
  await expect(page.getByText('Ese sitio lo ocupa')).toBeHidden()
  await page.mouse.click(p.x + 3, p.y)
  await expect(page.getByText('Ese sitio lo ocupa otro elemento: helecho.')).toBeVisible()
  expect(await elements(page)).toHaveLength(1)
})

test('Supr sobre un control deslizante no borra la planta; fuera de él, sí', async ({ page }) => {
  await open(page)
  await stage(page, [boulder])
  await clickAt(page, 0, 0, 0.15)
  await page.getByRole('slider', { name: 'Giro' }).focus()
  await page.keyboard.press('Backspace')
  await page.getByRole('slider', { name: /^Temperatura de la sala/ }).focus()
  await page.keyboard.press('Delete')
  expect(await elements(page)).toHaveLength(1)
  await page.evaluate(() => (document.activeElement as HTMLElement).blur())
  await page.keyboard.press('Delete')
  expect(await elements(page)).toHaveLength(0)
})

test('explica por qué algo no cabe y no lo coloca', async ({ page }) => {
  await open(page)
  await stage(page, [boulder])
  await library(page).getByRole('button', { name: 'Tronco' }).click()
  // Tan cerca del centro choca con cualquier giro del tronco, que es aleatorio.
  await clickAt(page, 0, 0.1)
  await expect(page.getByText('Ese sitio lo ocupa otro elemento: roca.')).toBeVisible()
  expect(await elements(page)).toHaveLength(1)
})

test('seleccionar, arrastrar, girar, escalar, duplicar y eliminar', async ({ page }) => {
  await open(page)
  await stage(page, [boulder])
  const panel = page.getByRole('heading', { name: 'Elemento seleccionado' })
  await clickAt(page, 0, 0, 0.15)
  await expect(panel).toBeVisible()

  await drag(page, await at(page, 0, 0, 0.15), await at(page, 0.6, 0.2, 0.15))
  await expect.poll(async () => (await elements(page))[0]!.x).toBeGreaterThan(0.4)
  const moved = (await elements(page))[0]!

  const center = async (name: string) => {
    const box = (await page.getByRole('button', { name, exact: true }).boundingBox())!
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  }
  const spin = await center('Girar')
  await drag(page, spin, { x: spin.x - 60, y: spin.y + 50 })
  await expect.poll(async () => Math.abs((await elements(page))[0]!.rotation[1])).toBeGreaterThan(0.3)
  const grow = await center('Cambiar tamaño')
  const middle = await at(page, moved.x, moved.z)
  await drag(page, grow, { x: grow.x + (middle.x - grow.x) * 0.4, y: grow.y + (middle.y - grow.y) * 0.4 })
  await expect.poll(async () => (await elements(page))[0]!.scale).toBeLessThan(0.75)

  // Cada arrastre es un solo paso del historial.
  await page.keyboard.press('Control+z')
  expect((await elements(page))[0]!.scale).toBe(0.8)
  await page.keyboard.press('Control+z')
  expect((await elements(page))[0]!.rotation[1]).toBe(0)
  await page.keyboard.press('Control+z')
  expect((await elements(page))[0]!.x).toBe(0)

  await page.getByRole('textbox', { name: 'Tamaño, valor' }).fill('50')
  await page.keyboard.press('Enter')
  expect((await elements(page))[0]!.scale).toBe(0.5)
  await page.getByRole('button', { name: 'Duplicar' }).click()
  expect(await elements(page)).toHaveLength(2)
  await page.getByRole('button', { name: 'Eliminar', exact: true }).click()
  expect(await elements(page)).toHaveLength(1)
  await expect(panel).toBeHidden()
})

test('orbitar no selecciona ni mueve; clic en vacío y Esc deseleccionan', async ({ page }) => {
  await open(page)
  await stage(page, [boulder])
  const p = await at(page, 0, 0, 0.15)
  const panel = page.getByRole('heading', { name: 'Elemento seleccionado' })
  await drag(page, p, { x: p.x + 90, y: p.y })
  await expect(panel).toBeHidden()
  expect((await elements(page))[0]).toMatchObject({ x: 0, z: 0 })
  await clickAt(page, 0, 0, 0.15)
  await expect(panel).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  await clickAt(page, 0, 0, 0.15)
  await expect(panel).toBeVisible()
  await clickAt(page, 0.7, 0.5)
  await expect(panel).toBeHidden()
})

test('colocar y mover solo con el teclado', async ({ page }) => {
  await open(page)
  await stage(page)
  await library(page).getByRole('button', { name: 'Helecho' }).focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Shift+ArrowRight')
  await page.keyboard.press('Shift+ArrowRight')
  await page.keyboard.press('Enter')
  const placed = await elements(page)
  expect(placed).toHaveLength(1)
  expect(placed[0]!.x).toBeGreaterThan(0.2)
})

test('una charca excava el terreno y se puede seleccionar', async ({ page }) => {
  await open(page)
  await stage(page)
  await library(page).getByRole('button', { name: 'Charca' }).click()
  await clickAt(page, 0, 0.3)
  await expect.poll(async () => (await elements(page)).length).toBe(1)
  expect(Math.min(...(await design(page)).terrain.heights)).toBeLessThan(-0.1)
  await page.keyboard.press('Escape')
  // La orilla cercana tapa el fondo desde esta cámara: se pincha la lámina.
  await clickAt(page, 0, 0.3, 0.16)
  await expect(page.getByRole('heading', { name: 'Elemento seleccionado' })).toBeVisible()
})

test('arrastrar una charca se lleva su hueco', async ({ page }) => {
  await open(page)
  await stage(page)
  await library(page).getByRole('button', { name: 'Charca' }).click()
  await clickAt(page, -0.5, 0.3)
  await expect.poll(async () => (await elements(page)).length).toBe(1)
  await page.keyboard.press('Escape')
  await clickAt(page, -0.5, 0.3, 0.16)
  await expect(page.getByRole('heading', { name: 'Elemento seleccionado' })).toBeVisible()
  await page.keyboard.press('ArrowRight')
  await expect.poll(async () => (await elements(page))[0]!.x).toBeGreaterThan(-0.5)
  await drag(page, await at(page, (await elements(page))[0]!.x, 0.3, 0.16), await at(page, 0.6, 0.3, 0.16))
  await expect.poll(async () => (await elements(page))[0]!.x).toBeGreaterThan(0.3)
  const { terrain } = await design(page)
  const column = Math.round(((-0.5 + terrain.halfExtent) / (2 * terrain.halfExtent)) * (terrain.size - 1))
  const row = Math.round(((0.3 + terrain.halfExtent) / (2 * terrain.halfExtent)) * (terrain.size - 1))
  expect(terrain.heights[row * terrain.size + column]).toBeCloseTo(0, 6)
})

test('buscar y filtrar en la biblioteca', async ({ page }) => {
  await open(page)
  const panel = library(page)
  await panel.getByRole('searchbox').fill('raices')
  await expect(panel.getByRole('button', { name: 'Raíces', exact: true })).toBeVisible()
  await expect(panel.getByRole('button', { name: 'Helecho' })).toBeHidden()
  await panel.getByRole('searchbox').fill('bonsái')
  await expect(panel.getByText('Nada coincide')).toBeVisible()
  await panel.getByRole('searchbox').fill('')
  await panel.getByRole('button', { name: 'Rocas' }).click()
  await expect(panel.getByRole('button', { name: 'Laja' })).toBeVisible()
  await expect(panel.getByRole('button', { name: 'Cúpula' })).toBeHidden()
  // El filtro por necesidades es de las plantas: no debe vaciar los musgos.
  await panel.getByRole('button', { name: 'Plantas', exact: true }).click()
  await panel.getByRole('button', { name: 'Mucha luz' }).click()
  await panel.getByRole('button', { name: 'Musgos' }).click()
  await expect(panel.getByText('Nada coincide')).toBeHidden()
  await expect(panel.getByRole('listitem')).toHaveCount(1)
})

test('cambiar de recipiente, capas y relieve se deshace paso a paso', async ({ page }) => {
  const problems = await open(page)
  const original = await design(page)
  const panel = library(page)
  await panel.getByRole('button', { name: 'Rectangular' }).click()
  await expect.poll(async () => (await design(page)).container).toBe('box')
  await panel.getByRole('button', { name: 'Sustratos' }).click()
  await panel.getByRole('button', { name: 'Arena', exact: true }).click()
  expect((await design(page)).substrate.at(-1)!.material).toBe('sand')
  await panel.getByRole('button', { name: 'Elevar' }).click()
  const { heights: before, size, halfExtent } = (await design(page)).terrain
  // El punto más alto siempre está a la vista; los hundidos los tapa el sustrato de delante.
  const top = before.indexOf(Math.max(...before))
  const along = (i: number) => (i / (size - 1)) * 2 * halfExtent - halfExtent
  const p = await at(page, along(top % size), along(Math.floor(top / size)))
  await page.mouse.move(p.x, p.y)
  await page.mouse.down()
  // El pincel avanza por fotograma dibujado: se mantiene hasta que se nota, no un tiempo fijo.
  await expect.poll(async () => Math.max(...(await design(page)).terrain.heights.map((h, i) => h - before[i]!))).toBeGreaterThan(0.03)
  await page.mouse.up()
  const after = (await design(page)).terrain.heights
  expect(Math.min(...after.map((h, i) => h - before[i]!))).toBeGreaterThanOrEqual(0)
  await page.keyboard.press('Escape')
  for (let i = 0; i < 3; i++) await page.keyboard.press('Control+z')
  const restored = await design(page)
  expect(restored.container).toBe('dome')
  expect(restored.elements).toEqual(original.elements)
  expect(restored.terrain).toEqual(original.terrain)
  expect(problems).toEqual([])
})

/** ¿Responde la cámara al arrastrar sobre el fondo? */
async function orbits(page: Page) {
  const angle = () => page.evaluate(() => {
    const { camera } = (window as unknown as { __three: { get(): { camera: { position: { x: number; z: number } } } } }).__three.get()
    return Math.atan2(camera.position.x, camera.position.z)
  })
  const before = await angle()
  await drag(page, { x: 480, y: 140 }, { x: 600, y: 140 })
  await page.waitForTimeout(300)
  return Math.abs((await angle()) - before) > 0.05
}

const handle = async (page: Page, name: string) => {
  const box = (await page.getByRole('button', { name, exact: true }).boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

test('cancelar a mitad de un giro no deja la cámara bloqueada', async ({ page }) => {
  await open(page)
  await stage(page, [boulder])
  await clickAt(page, 0, 0, 0.15)
  const spin = await handle(page, 'Girar')
  await page.mouse.move(spin.x, spin.y)
  await page.mouse.down()
  await page.mouse.move(spin.x - 30, spin.y + 20, { steps: 4 })
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Girar', exact: true })).toBeHidden()
  await page.mouse.up()
  expect(await orbits(page)).toBe(true)
})

test('el tirador de tamaño sigue al cursor también en plantas pequeñas', async ({ page }) => {
  await open(page)
  await stage(page, [{ id: 'fit', category: 'plant', variant: 'fittonia', x: 0, z: 0, scale: 1 }])
  await clickAt(page, 0, 0, 0.05)
  const grip = await handle(page, 'Cambiar tamaño')
  const middle = await at(page, 0, 0)
  // Un poco hacia dentro y quieto allí muchos movimientos: la escala no debe seguir cayendo.
  await page.mouse.move(grip.x, grip.y)
  await page.mouse.down()
  const target = { x: grip.x + (middle.x - grip.x) * 0.1, y: grip.y + (middle.y - grip.y) * 0.1 }
  for (let i = 0; i < 20; i++) await page.mouse.move(target.x + (i % 2), target.y)
  await page.mouse.up()
  const { scale } = (await elements(page))[0]!
  expect(scale).toBeGreaterThan(0.75)
  expect(scale).toBeLessThan(0.97)
})

test('lo que tapa el terreno no se selecciona', async ({ page }) => {
  await open(page)
  await stage(page, [{ ...boulder, z: -0.5, scale: 0.6 }])
  const panel = page.getByRole('heading', { name: 'Elemento seleccionado' })
  const p = await at(page, 0, -0.5, 0.1)
  await page.evaluate(() => {
    const s = (window as unknown as Dev).__diorama.useStudio.getState()
    const { terrain } = s.design
    const step = (2 * terrain.halfExtent) / (terrain.size - 1)
    s.setDesign({ ...s.design, terrain: { ...terrain, heights: terrain.heights.map((h, i) => {
      const z = Math.floor(i / terrain.size) * step - terrain.halfExtent
      return z > -0.1 && z < 0.4 ? 0.9 : h
    }) } })
  })
  await page.waitForTimeout(400)
  await page.mouse.move(p.x, p.y)
  await page.mouse.click(p.x, p.y)
  await page.waitForTimeout(200)
  await expect(panel).toBeHidden()
})

test('lo arrastrado sigue al cursor aunque el movimiento llegue de golpe', async ({ page }) => {
  await open(page)
  await stage(page, [{ id: 'r', category: 'rock', variant: 'boulder', x: 0, z: 0 }])
  await clickAt(page, 0, 0, 0.1)
  await expect(page.getByRole('heading', { name: 'Elemento seleccionado' })).toBeVisible()
  const from = await at(page, 0, 0, 0.1)
  const to = await at(page, 0.6, 0, 0.1)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  // Un solo salto para todo el recorrido y otro mínimo: antes, el primero se perdía.
  await page.mouse.move(to.x, to.y)
  await page.mouse.move(to.x + 1, to.y)
  await page.waitForTimeout(100)
  await page.mouse.up()
  await expect.poll(async () => (await elements(page))[0]!.x).toBeGreaterThan(0.5)
})

test('podar un helecho lo encoge, y deshacer le devuelve su tamaño', async ({ page }) => {
  const problems = await open(page)
  await stage(page, [{ id: 'h', category: 'plant', variant: 'fern', x: 0, z: 0 }, { id: 'c', category: 'plant', variant: 'cactus', x: 0.8, z: 0.3 }])
  const size = () => page.evaluate(() => (window as unknown as Dev).__diorama.getEco().plants.h!.size)
  const panel = page.getByRole('complementary', { name: 'Ecosistema' })
  const prune = panel.getByRole('button', { name: 'Podar', exact: true })
  await clickAt(page, 0, 0, 0.1)
  // Recién plantado no hay nada que cortar, y lo dice.
  await expect(prune).toHaveAttribute('aria-disabled', 'true')
  await expect(prune).toHaveAccessibleDescription(/^Se puede podar cuando pase del 40\s% de su tamaño\.$/)
  await page.evaluate(() => {
    const { useStudio, getEco } = (window as unknown as Dev).__diorama
    getEco().plants.h!.size = 0.8
    useStudio.getState().refresh()
  })
  await prune.click()
  await expect(page.getByText('Planta podada. Lo cortado abona el suelo.')).toBeVisible()
  expect(await size()).toBeCloseTo(0.52, 6)
  await expect(prune).toBeFocused()
  await page.getByRole('button', { name: 'Deshacer' }).click()
  expect(await size()).toBe(0.8)
  // Un cactus no se recorta, y en el modo creativo el porte se elige.
  await panel.getByRole('button', { name: 'Creativo' }).click()
  await expect(prune).toHaveCount(0)
  await panel.getByRole('group', { name: 'Modo de uso' }).getByRole('button', { name: 'Ecosistema' }).click()
  await expect(prune).toBeVisible()
  await clickAt(page, 0.8, 0.3, 0.05)
  await expect(panel.locator('#inspector').getByText('Mammillaria sp.')).toBeVisible()
  await expect(prune).toHaveCount(0)
  expect(problems).toEqual([])
})
