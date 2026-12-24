import { expect, test } from '@playwright/test'
import { open } from './helpers'

test('el historial cuenta qué ha pasado y por qué', async ({ page }) => {
  const problems = await open(page)
  await page.getByRole('button', { name: 'Regar' }).click()
  await page.getByRole('button', { name: '+7 días' }).click()
  await page.getByRole('button', { name: '+1 día' }).click()
  await expect(page.getByText(/^Día 9$/)).toBeVisible({ timeout: 20_000 })
  await page.getByRole('button', { name: 'Historial' }).click()
  const dialog = page.getByRole('dialog', { name: 'Historial' })
  await expect(dialog.locator('figure')).toHaveCount(6)

  const week = await dialog.locator('figure[data-metric=soil] path.stroke-forest').getAttribute('d')
  await dialog.getByRole('button', { name: '24 horas' }).click()
  await expect(dialog.getByRole('button', { name: '24 horas' })).toHaveAttribute('aria-pressed', 'true')
  expect(await dialog.locator('figure[data-metric=soil] path.stroke-forest').getAttribute('d')).not.toBe(week)

  // El riego del día 1 solo entra en el periodo largo.
  await expect(dialog.getByRole('button', { name: 'Riegos 0' })).toBeVisible()
  await dialog.getByRole('button', { name: '30 días' }).click()
  await dialog.getByRole('button', { name: 'Riegos 1' }).click()
  const events = dialog.getByRole('list', { name: 'Sucesos del periodo' }).getByRole('listitem')
  await expect(events).toHaveCount(1)
  await expect(events).toContainText('Riego de 100 ml')

  // El instante se recorre con el teclado y cambia todas las lecturas.
  const scrubber = dialog.getByRole('slider')
  await scrubber.press('Home')
  await expect(scrubber).toHaveAttribute('aria-valuetext', /día 1|día 2/)
  await dialog.getByText('Ver las mediciones en una tabla').click()
  await expect(dialog.getByRole('row').nth(5)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  expect(problems).toEqual([])
})

test('un diagnóstico explica la causa, lleva a la planta y se corrige', async ({ page }) => {
  const problems = await open(page)
  const panel = page.getByRole('complementary', { name: 'Ecosistema' })
  await expect(panel.getByText('El ecosistema presenta condiciones relativamente estables.')).toBeVisible()
  const amount = panel.getByLabel(/^Riego/)
  await amount.press('End')
  for (let i = 0; i < 6; i++) await panel.getByRole('button', { name: 'Regar' }).click()
  await expect(panel.getByText('El suelo no admite más agua')).toBeVisible()
  await expect(panel.locator('[data-diagnosis=waterlogged-base]')).toBeVisible()

  await panel.getByLabel(/^Temperatura de la sala/).press('End')
  await page.getByRole('button', { name: '+1 día' }).click()
  const heat = panel.locator('[data-diagnosis=heat]')
  await expect(heat).toBeVisible({ timeout: 15_000 })
  await heat.locator('summary').click()
  await expect(heat).toContainText('Baja la temperatura de la sala')
  await heat.getByRole('button', { name: 'Ver la más afectada' }).click()
  await expect(panel.getByRole('button', { name: 'Eliminar' })).toBeVisible()
  expect(problems).toEqual([])
})
