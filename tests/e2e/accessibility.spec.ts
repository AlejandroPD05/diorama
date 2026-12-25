import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { open, ready } from './helpers'

/** WCAG 2.2 A y AA, contraste incluido. La escena 3D no tiene contenido que axe pueda leer. */
async function audit(page: Page) {
  // Las entradas de los paneles son animadas: a medio aparecer, el contraste no es el real.
  await page.waitForTimeout(700)
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).exclude('canvas').analyze()
  return violations.map((v) => `${v.id}: ${v.nodes.map((n) => `${n.target.join(' ')} ${n.any[0]?.message ?? ''}`).slice(0, 4).join(' | ')}`)
}

test('la bienvenida cumple WCAG AA', async ({ page }) => {
  await ready(page)
  await page.getByRole('button', { name: 'Crear un nuevo ecosistema' }).click()
  expect(await audit(page)).toEqual([])
})

for (const theme of ['clara', 'oscura'] as const) {
  test(`el estudio y sus diálogos cumplen WCAG AA en apariencia ${theme}`, async ({ page }) => {
    await open(page)
    if (theme === 'oscura') await page.getByRole('button', { name: 'Usar apariencia oscura' }).click()
    await page.getByRole('button', { name: '+1 día' }).click()
    await page.getByRole('button', { name: 'Pausar' }).click()
    expect.soft(await audit(page), 'ecosistema').toEqual([])

    await page.getByRole('button', { name: 'Observar' }).click()
    expect.soft(await audit(page), 'observar').toEqual([])
    await page.keyboard.press('Escape')

    await page.locator('[data-catalog=cactus]').click()
    expect.soft(await audit(page), 'ficha de una especie').toEqual([])
    await page.keyboard.press('Escape')

    await page.getByRole('button', { name: 'Historial' }).click()
    expect.soft(await audit(page), 'historial').toEqual([])
    await page.keyboard.press('Escape')

    await page.getByRole('button', { name: 'Proyectos' }).click()
    expect.soft(await audit(page), 'proyectos').toEqual([])
    await page.keyboard.press('Escape')

    await page.getByRole('button', { name: 'Experimentación' }).click()
    await page.getByRole('button', { name: '¿Y si…?' }).click()
    await page.getByRole('button', { name: 'Calcular' }).click()
    await expect(page.locator('dialog figure')).toHaveCount(8, { timeout: 30_000 })
    expect.soft(await audit(page), 'proyecciones').toEqual([])
    await page.keyboard.press('Escape')

    await page.getByRole('button', { name: 'Calibrar' }).click()
    await page.getByLabel('Temperatura (°C)').fill('21')
    await page.getByRole('button', { name: 'Anotar' }).click()
    expect.soft(await audit(page), 'calibración').toEqual([])
    await page.keyboard.press('Escape')

    await page.getByRole('button', { name: 'Creativo' }).click()
    expect.soft(await audit(page), 'creativo').toEqual([])
  })
}

test('se puede construir y regar solo con el teclado', async ({ page }) => {
  const problems = await open(page)
  const count = () => page.evaluate(() => (window as unknown as { __diorama: { useStudio: { getState(): { design: { elements: unknown[] } } } } }).__diorama.useStudio.getState().design.elements.length)
  const eye = () => page.evaluate(() => (window as unknown as { __three: { camera: { position: { x: number } } } }).__three.camera.position.x)
  const x = await eye()
  await page.keyboard.press('ArrowRight')
  expect(await eye()).toBeGreaterThan(x)
  const before = await count()
  const card = page.getByRole('button', { name: 'Musgo', exact: false }).and(page.locator('[data-catalog]')).first()
  await card.focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await expect.poll(count).toBe(before + 1)
  await page.keyboard.press('Escape')

  const spot = page.getByRole('button', { name: 'Elegir dónde' })
  await spot.focus()
  await page.keyboard.press('Space')
  await expect(page.getByText('Pulsa donde quieras regar 20 ml')).toBeVisible()
  const reading = async () => Number(/zona: (\d+)/.exec((await page.getByText('Humedad de la zona').textContent())!)![1])
  await page.keyboard.press('ArrowRight')
  const dry = await reading()
  await page.keyboard.press('Enter')
  await expect.poll(reading).toBeGreaterThan(dry)
  await page.keyboard.press('Escape')
  await expect(page.getByText('Humedad de la zona')).toBeHidden()
  expect(problems).toEqual([])
})

test('el foco no se pierde cuando desaparece el control que lo tenía', async ({ page }) => {
  await ready(page)
  const focused = () => page.evaluate(() => document.activeElement?.textContent?.trim() || document.activeElement?.getAttribute('aria-label'))
  await page.getByRole('button', { name: 'Explorar ecosistema de demostración' }).press('Enter')
  await expect.poll(focused).toBe('Biblioteca')

  await page.locator('[data-catalog]').first().press('Enter')
  await page.getByRole('button', { name: 'Terminar' }).press('Enter')
  await expect.poll(focused).toBe('Biblioteca')

  await page.evaluate(() => {
    const { useEditor, useStudio } = (window as unknown as { __diorama: { useEditor: { getState(): { select(id: string): void } }; useStudio: { getState(): { design: { elements: { id: string }[] } } } } }).__diorama
    useEditor.getState().select(useStudio.getState().design.elements[0]!.id)
  })
  await page.getByRole('button', { name: 'Eliminar' }).press('Enter')
  await expect.poll(focused).toBe('Ecosistema')

  await page.getByRole('button', { name: 'Proyectos' }).press('Enter')
  await page.getByRole('button', { name: /^Reiniciar / }).press('Enter')
  await page.getByRole('button', { name: 'Reiniciar', exact: true }).press('Enter')
  await expect.poll(focused).toBe('Proyectos')
})

test('sin WebGL se explica el fallo y el ecosistema sigue funcionando', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return kind.startsWith('webgl') ? null : (original as (...a: unknown[]) => unknown).call(this, kind, ...rest)
    } as typeof original
  })
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('No se puede mostrar el terrario en 3D')
  await page.getByRole('button', { name: 'Explorar ecosistema de demostración' }).click()
  await page.getByRole('button', { name: '+1 día' }).click()
  await expect(page.getByText('Día 2', { exact: true })).toBeVisible()
})
