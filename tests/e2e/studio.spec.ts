import { expect, test, type Page } from '@playwright/test'
import { open } from './helpers'

const reading = (page: Page, label: string) =>
  page.getByText(label, { exact: true }).locator('xpath=following-sibling::span').innerText().then((t) => parseFloat(t.replace(',', '.')))

test('carga la demo sin errores de consola y el tiempo corre', async ({ page }) => {
  const problems = await open(page)
  await expect(page.getByRole('heading', { name: 'DIORAMA' })).toBeVisible()
  await page.getByRole('button', { name: '100×' }).click()
  await expect(page.getByText('Día 2')).toBeVisible({ timeout: 15_000 })
  expect(problems).toEqual([])
})

test('pausar detiene la evolución y avanzar un día funciona en pausa', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Pausar' }).click()
  const minutes = () => page.evaluate(() => (window as unknown as { __diorama: { getEco(): { minutes: number } } }).__diorama.getEco().minutes)
  const before = await minutes()
  await page.waitForTimeout(1500)
  expect(await minutes()).toBe(before)
  await page.getByRole('button', { name: '+1 día' }).click()
  await expect.poll(minutes).toBe(before + 1440)
  await expect(page.getByText('Día 2')).toBeVisible()
})

test('regar sube la humedad del sustrato y abrir la tapa seca el aire', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Pausar' }).click()
  const soil = await reading(page, 'Humedad del sustrato')
  await page.getByRole('button', { name: 'Regar' }).click()
  await expect.poll(() => reading(page, 'Humedad del sustrato')).toBeGreaterThan(soil)
  const air = await reading(page, 'Humedad del aire')
  const lid = page.getByRole('slider', { name: 'Apertura de la tapa' })
  await lid.focus()
  await lid.press('End')
  await page.getByRole('button', { name: '+1 día' }).click()
  await expect.poll(() => reading(page, 'Humedad del aire')).toBeLessThan(air)
})

test('el agua que no cabe en el drenaje se retira y queda anotada', async ({ page }) => {
  const problems = await open(page)
  await page.getByRole('button', { name: 'Pausar' }).click()
  await expect(page.getByRole('button', { name: 'No sobra agua en el fondo' })).toHaveAttribute('aria-disabled', 'true')
  const dose = page.getByRole('slider', { name: 'Riego' })
  await dose.focus()
  await dose.press('End')
  for (let i = 0; i < 6; i++) await page.getByRole('button', { name: 'Regar' }).click()
  await page.getByRole('button', { name: /^Retirar .+ que sobran$/ }).click()
  await expect(page.getByRole('button', { name: 'No sobra agua en el fondo' })).toBeFocused()
  await page.getByRole('button', { name: 'Historial' }).click()
  await expect(page.getByText(/^Se retiran .+ de agua$/).first()).toBeVisible()
  expect(problems).toEqual([])
})

test('el modo observación oculta la interfaz y Esc la devuelve', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Observar' }).click()
  await expect(page.getByRole('button', { name: 'Regar' })).toBeHidden()
  await expect(page.getByRole('button', { name: 'Salir (Esc)' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Regar' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Observar' })).toBeFocused()
})

test('la apariencia elegida se conserva al recargar', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Usar apariencia oscura' }).click()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
})
