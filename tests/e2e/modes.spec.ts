import { expect, test } from '@playwright/test'
import { open, ready } from './helpers'

interface Inspected { __diorama: { getEco(): { minutes: number } } }

test('el modo creativo detiene el tiempo y deja elegir la luz y el porte', async ({ page }) => {
  const problems = await open(page)
  const panel = page.getByRole('complementary', { name: 'Ecosistema' })
  await panel.getByRole('button', { name: 'Creativo' }).click()
  await expect(page.getByRole('button', { name: '+1 día' })).toBeHidden()
  await expect(panel.getByRole('button', { name: 'Regar' })).toBeHidden()

  const minutes = () => page.evaluate(() => (window as unknown as Inspected).__diorama.getEco().minutes)
  const before = await minutes()
  await page.getByRole('slider', { name: 'Hora de la luz' }).press('End')
  await expect(page.getByRole('region', { name: 'Luz de la escena' })).toContainText('23:45')
  await panel.getByRole('button', { name: 'Jóvenes' }).click()
  await expect(panel.getByText('Al 40 % de su tamaño').first()).toBeVisible()
  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect(panel.getByText('Al 40 % de su tamaño')).toHaveCount(0)
  expect(await minutes()).toBe(before)

  // El modo y la hora elegida se guardan con el proyecto.
  await page.keyboard.press('Control+s')
  await page.reload()
  await page.getByRole('button', { name: /^Continuar con/ }).click()
  await expect(page.getByRole('region', { name: 'Luz de la escena' })).toContainText('23:45')
  await panel.getByRole('group', { name: 'Modo de uso' }).getByRole('button', { name: 'Ecosistema' }).click()
  await expect.poll(minutes, { timeout: 15_000 }).toBeGreaterThan(before)
  expect(problems).toEqual([])
})

test('experimentar fuerza las condiciones y proyecta sin tocar el ecosistema', async ({ page }) => {
  const problems = await open(page)
  const panel = page.getByRole('complementary', { name: 'Ecosistema' })
  await panel.getByRole('button', { name: 'Experimentación' }).click()
  await page.getByRole('button', { name: 'Pausar' }).click()
  await panel.getByRole('slider', { name: /^Humedad del sustrato/ }).press('Home')
  await expect(panel.locator('[data-diagnosis=drought]')).toBeVisible()
  await panel.getByRole('slider', { name: /^Humedad del sustrato/ }).press('End')

  const eco = () => page.evaluate(() => JSON.stringify((window as unknown as Inspected).__diorama.getEco()))
  const before = await eco()
  await panel.getByRole('button', { name: '¿Y si…?' }).click()
  const dialog = page.getByRole('dialog', { name: '¿Y si…?' })
  await dialog.getByLabel('¿Qué pasaría si…').selectOption('water')
  await dialog.getByLabel('Cantidad').press('End')
  await dialog.getByLabel('Frecuencia').press('Home')
  await dialog.getByLabel('Durante').press('Home')
  await dialog.getByLabel('Durante').press('ArrowRight')
  await dialog.getByRole('button', { name: 'Calcular' }).click()
  await expect(dialog.locator('figure')).toHaveCount(6, { timeout: 30_000 })
  await expect(dialog.getByText('Proyección', { exact: true })).toBeVisible()
  await expect(dialog.getByText('Si riegas 400 ml cada día', { exact: true })).toBeVisible()
  await expect(dialog.getByText('Si todo sigue igual', { exact: true })).toBeVisible()
  await expect(dialog.locator('figure[data-metric=soil] [data-series=altered]')).toHaveAttribute('d', /L/)
  expect(await eco()).toBe(before)

  // Quien nunca ha regado ya vive en ese futuro.
  await dialog.getByLabel('¿Qué pasaría si…').selectOption('stop-watering')
  await dialog.getByRole('button', { name: 'Calcular' }).click()
  await expect(dialog.getByText('Es lo que ya haces')).toBeVisible({ timeout: 30_000 })
  await expect(dialog.locator('[data-series=altered]')).toHaveCount(0)
  expect(problems).toEqual([])
})

test('un proyecto nuevo puede empezar en modo creativo', async ({ page }) => {
  const problems = await ready(page)
  await page.getByRole('button', { name: 'Crear un nuevo ecosistema' }).click()
  await page.getByRole('button', { name: 'Creativo' }).click()
  await page.getByRole('button', { name: 'Cilindro' }).click()
  await expect(page.getByRole('region', { name: 'Luz de la escena' })).toBeVisible()
  await expect(page.getByText('Coloca alguna planta para elegir su porte.')).toBeVisible()
  expect(problems).toEqual([])
})
