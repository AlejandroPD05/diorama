import { expect, test, type Page } from '@playwright/test'
import { open } from './helpers'

interface Inspected { __diorama: { getEco(): { cells: { soilWater: number[] }; events: { kind: string; data: { liters: number } }[] }; useStudio: { getState(): { design: { elements: { id: string }[] } } } } }

/** Nada se sale por los lados ni se solapa: cada pieza de la interfaz tiene su sitio. */
async function expectTidy(page: Page) {
  const problems = await page.evaluate(() => {
    const boxes = [...document.querySelectorAll('header[data-chrome], [data-chrome=top]:not(header) > :not(.sr-only), aside button[aria-expanded]:first-child, aside > div, section[data-chrome]')]
      .filter((e) => (e as HTMLElement).checkVisibility({ visibilityProperty: true })).map((e) => ({ name: e.tagName + (e.textContent ?? '').slice(0, 18), r: e.getBoundingClientRect() })).filter((b) => b.r.width && b.r.height)
    const found: string[] = []
    for (const [i, a] of boxes.entries()) {
      if (a.r.left < 0 || a.r.top < 0 || a.r.right > innerWidth + 0.5 || a.r.bottom > innerHeight + 0.5) found.push(`${a.name} se sale`)
      for (const b of boxes.slice(i + 1)) if (Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 1 && Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > 1) found.push(`${a.name} tapa ${b.name}`)
    }
    return found
  })
  expect(problems).toEqual([])
}

for (const [width, height] of [[360, 640], [390, 844], [768, 1024], [844, 390], [640, 360], [667, 375], [932, 430], [1093, 520], [912, 1368]] as const) {
  test(`a ${width} × ${height} los paneles son hojas de una en una`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const problems = await open(page)
    const [library, ecosystem] = [page.getByRole('button', { name: 'Biblioteca' }), page.getByRole('complementary', { name: 'Ecosistema' }).getByRole('button', { name: 'Ecosistema' }).first()]
    await expect(library).toHaveAttribute('aria-expanded', 'false')
    await expectTidy(page)
    await library.click()
    await expect(page.getByRole('searchbox')).toBeVisible()
    await expectTidy(page)
    // Con cualquier alto se llega a las tarjetas desplazando la hoja.
    const card = page.locator('[data-catalog]').first()
    await card.scrollIntoViewIfNeeded()
    await expect(card).toBeInViewport({ ratio: 0.6 })
    await ecosystem.click()
    await expect(library).toHaveAttribute('aria-expanded', 'false')
    await page.getByRole('button', { name: 'Regar' }).scrollIntoViewIfNeeded()
    await expect(page.getByRole('button', { name: 'Regar' })).toBeInViewport()
    await expectTidy(page)
    await page.getByRole('button', { name: 'Creativo' }).click()
    await expectTidy(page)
    expect(problems).toEqual([])
  })
}

for (const [width, height] of [[360, 640], [640, 360], [768, 1024], [900, 600]] as const) {
  test(`a ${width} × ${height} cabe el resumen de un avance detenido`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await open(page)
    const temperature = page.getByRole('slider', { name: /^Temperatura de la sala/ })
    const ecosystem = page.getByRole('complementary', { name: 'Ecosistema' }).getByRole('button', { name: 'Ecosistema' }).first()
    if (width < 900) await ecosystem.click()
    await temperature.press('End')
    if (width < 900) await ecosystem.click()
    await page.getByRole('button', { name: '+7 días' }).click()
    await expect(page.getByText(/^Me he parado el día \d+: hace calor\./)).toBeVisible()
    for (const name of ['Seguir', 'Ver la planta', 'Ver sucesos', 'Cerrar el resumen', 'Reanudar', '+7 días']) await expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 1 })
    if (width < 900) return expectTidy(page)
    // En escritorio el resumen flota sobre la barra, entre los paneles y por debajo de los avisos.
    const report = (await page.locator('[data-skip-report]').boundingBox())!
    for (const other of await page.locator('aside > div, section[aria-label=Guía]').all()) {
      const box = (await other.boundingBox())!
      expect(box.x + box.width <= report.x || report.x + report.width <= box.x || box.y + box.height <= report.y).toBe(true)
    }
  })
}

test('cambiar el radio del pincel no cierra la hoja', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page)
  const library = page.getByRole('button', { name: 'Biblioteca' })
  await library.click()
  await page.getByRole('button', { name: 'Sustratos' }).click()
  await page.getByRole('button', { name: 'Elevar' }).click()
  await expect(library).toHaveAttribute('aria-expanded', 'false')
  await library.click()
  const radius = page.getByRole('slider', { name: 'Radio del pincel' })
  await radius.press('ArrowRight')
  await radius.press('ArrowRight')
  await expect(radius).toBeFocused()
})

test.describe('táctil', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  test('se coloca, se selecciona y se riega tocando la escena', async ({ page }) => {
    const problems = await open(page)
    const count = () => page.evaluate(() => (window as unknown as Inspected).__diorama.useStudio.getState().design.elements.length)
    const before = await count()
    await page.getByRole('button', { name: 'Biblioteca' }).tap()
    await page.getByRole('button', { name: 'Musgos' }).tap()
    await page.locator('[data-catalog]').first().tap()
    // La hoja se aparta para dejar ver la escena.
    await expect(page.getByRole('searchbox')).toBeHidden()
    await page.waitForTimeout(700)
    for (const [x, y] of [[195, 460], [150, 480], [240, 480], [195, 495], [120, 470], [280, 470]] as const) {
      await page.touchscreen.tap(x, y)
      if (await count() > before) break
    }
    expect(await count()).toBe(before + 1)
    await page.getByRole('button', { name: 'Terminar' }).tap()

    await page.touchscreen.tap(150, 330)
    await expect(page.getByRole('button', { name: 'Ver y editar' })).toBeVisible()
    await page.getByRole('button', { name: 'Ver y editar' }).tap()
    await expect(page.getByRole('heading', { name: 'Elemento seleccionado' })).toBeVisible()

    await page.getByRole('button', { name: 'Elegir dónde' }).tap()
    await page.waitForTimeout(700)
    const wet = () => page.evaluate(() => (window as unknown as Inspected).__diorama.getEco().events.filter((e) => e.kind === 'watering').map((e) => e.data.liters))
    await page.touchscreen.tap(195, 470)
    await expect.poll(wet).toEqual([0.02])
    expect(problems).toEqual([])
  })
})
