import { expect, test } from '@playwright/test'
import { open, ready } from './helpers'

test('se crea un terrario árido: empieza vacío, con su ambiente y sus especies por delante', async ({ page }) => {
  const problems = await ready(page)
  await page.getByRole('button', { name: 'Crear un nuevo ecosistema' }).click()
  await page.getByRole('group', { name: 'Bioma' }).getByRole('button', { name: 'Árido' }).click()
  await page.getByRole('group', { name: 'Elige un recipiente' }).getByRole('button', { name: 'Rectangular' }).click()
  await expect(page.getByRole('button', { name: 'Observar' })).toBeVisible()
  const library = page.getByRole('complementary', { name: 'Biblioteca' })
  await library.getByRole('group', { name: 'Categoría' }).getByRole('button', { name: 'Plantas' }).click()
  await expect(library.getByText('Para un terrario árido')).toBeVisible()
  await expect(library.locator('[data-catalog]').first()).toHaveAttribute('data-catalog', 'cactus')
  await expect(page.getByRole('slider', { name: /^Apertura de la tapa/ })).toHaveValue('1')

  // El bioma se guarda con el proyecto.
  await page.keyboard.press('Control+s')
  await page.reload()
  await page.getByRole('button', { name: /^Continuar con/ }).click()
  await library.getByRole('group', { name: 'Categoría' }).getByRole('button', { name: 'Plantas' }).click()
  await expect(library.getByText('Para un terrario árido')).toBeVisible()
  expect(problems).toEqual([])
})

for (const [button, name] of [['Bosque templado', 'Bosque templado'], ['Desierto', 'Desierto']] as const) {
  test(`la demostración «${name}» se abre y evoluciona sin errores`, async ({ page }) => {
    const problems = await ready(page)
    await page.getByRole('group', { name: 'Otras demostraciones' }).getByRole('button', { name: button }).click()
    await expect(page.getByRole('textbox', { name: 'Nombre del proyecto' })).toHaveValue(name)
    await page.getByRole('button', { name: '+7 días' }).click()
    await expect(page.getByText('Día 8', { exact: true })).toBeVisible({ timeout: 20_000 })
    expect(problems).toEqual([])
  })
}

test('soltar fauna aumenta la población y queda en el historial', async ({ page }) => {
  const problems = await open(page)
  await page.getByRole('button', { name: 'Pausar' }).click()
  const panel = page.getByRole('complementary', { name: 'Ecosistema' })
  const springtails = panel.locator('[data-fauna=springtails]')
  await expect(springtails).toContainText(/Unos \d+/)
  const before = Number(/Unos (\d+)/.exec(await springtails.innerText())![1])
  await springtails.getByRole('button', { name: 'Soltar 50 colémbolos' }).click()
  await expect(springtails).toContainText(`Unos ${before + 50}`)
  await page.getByRole('button', { name: 'Historial' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Colémbolos')
  expect(problems).toEqual([])
})
