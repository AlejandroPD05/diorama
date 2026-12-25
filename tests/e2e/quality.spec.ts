import { expect, test, type Page } from '@playwright/test'
import { open } from './helpers'

/** Imágenes dibujadas en unos segundos, sin contar lo que React Three Fiber actualiza sin pintar. */
const drawn = (page: Page, seconds: number) => page.evaluate(async (ms) => {
  const { gl } = (window as unknown as { __three: { get(): { gl: { info: { render: { frame: number } } } } } }).__three.get()
  const before = gl.info.render.frame
  await new Promise((done) => setTimeout(done, ms))
  return gl.info.render.frame - before
}, seconds * 1000)

const canvas = (page: Page) => page.evaluate(() => {
  const { gl, scene } = (window as unknown as { __three: { get(): { gl: { getContext(): WebGL2RenderingContext }; scene: { getObjectByName(n: string): { count: number } | undefined } } } }).__three.get()
  return { antialias: gl.getContext().getContextAttributes()?.antialias, tufts: scene.getObjectByName('moss-tufts')?.count ?? Infinity }
})

test('la calidad se cambia sin perder el terrario y se recuerda', async ({ page }) => {
  const problems = await open(page)
  const high = await canvas(page)
  expect(high.antialias).toBe(true)
  await page.getByRole('button', { name: 'Pausar' }).click()
  await page.getByRole('button', { name: 'Calidad de la imagen' }).click()
  const dialog = page.getByRole('dialog', { name: 'Calidad de la imagen' })
  await expect(dialog.getByRole('radio', { name: /Automática \(ahora, alta\)/ })).toBeChecked()
  // La gráfica funciona: no hay nada que arreglar.
  await expect(dialog.getByText('Tu tarjeta gráfica no se está usando')).toHaveCount(0)
  await dialog.getByRole('radio', { name: /Ligera/ }).check()
  await page.keyboard.press('Escape')
  await expect.poll(async () => (await canvas(page)).antialias).toBe(false)
  await expect.poll(async () => (await canvas(page)).tufts).toBeLessThan(high.tufts / 2)
  await expect(page.getByText('Preparando el terrario')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Observar' })).toBeVisible()
  // En pausa y sin tocar nada no se dibuja.
  await page.waitForTimeout(3000)
  expect(await drawn(page, 2)).toBeLessThanOrEqual(1)

  // Al girar sí, y la vista cambia.
  const drawing = drawn(page, 2)
  await page.mouse.move(720, 230)
  await page.mouse.down()
  await page.mouse.move(900, 240, { steps: 20 })
  await page.mouse.up()
  expect(await drawing).toBeGreaterThan(3)

  await page.reload()
  await page.getByText('Preparando el terrario').waitFor({ state: 'detached' })
  expect((await canvas(page)).antialias).toBe(false)
  expect(problems).toEqual([])
})
