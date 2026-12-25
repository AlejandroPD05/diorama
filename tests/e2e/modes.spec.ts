import { expect, test, type Page } from '@playwright/test'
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
  await expect(dialog.locator('figure')).toHaveCount(8, { timeout: 30_000 })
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

interface Lab {
  __diorama: {
    getEco(): { minutes: number; cells: { soilWater: number[] }; drainageWater: number; ponds: Record<string, number>; plants: Record<string, { alive: boolean }> }
    useStudio: { getState(): { design: unknown; setPaused(paused: boolean): void; setEnvironment(patch: { ventilation: number }): void } }
    useProjects: { getState(): { current: { id: string } | null; exportFile(id: string): { content: string } | null } }
  }
}
/** Seca la demostración, la deja `days` días abierta y devuelve su archivo. */
const driedOut = (page: Page, days: number) => page.evaluate(async (days) => {
  const { getEco, useStudio, useProjects } = (window as unknown as Lab).__diorama
  const { advanceEcosystem } = (await import(/* @vite-ignore */ '/src/ecology/index.ts' as string)) as { advanceEcosystem(eco: unknown, design: unknown, minutes: number): void }
  const { setPaused, setEnvironment } = useStudio.getState()
  setPaused(true)
  setEnvironment({ ventilation: 1 })
  const eco = getEco()
  eco.cells.soilWater = eco.cells.soilWater.map(() => 0)
  eco.drainageWater = 0
  for (const id of Object.keys(eco.ponds)) eco.ponds[id] = 0
  advanceEcosystem(eco, useStudio.getState().design, days * 1440)
  return useProjects.getState().exportFile(useProjects.getState().current!.id)!.content
}, days)
const living = (page: Page) => page.evaluate(() => Object.values((window as unknown as Lab).__diorama.getEco().plants).filter((p) => p.alive).length)

test('con todo muerto explica la causa y deja replantar, deshacer, elegir otras o volver al día 1', async ({ page }) => {
  const problems = await open(page)
  const file = await driedOut(page, 12)
  await page.getByRole('button', { name: 'Proyectos' }).click()
  await page.locator('[data-import]').setInputFiles({ name: 'seco.json', mimeType: 'application/json', buffer: Buffer.from(file) })
  await expect(page.getByRole('dialog', { name: 'Proyectos' })).toBeHidden()
  const panel = page.getByRole('complementary', { name: 'Ecosistema' })
  const aftermath = panel.locator('[data-aftermath]')
  await expect(aftermath).toContainText(/Las \d+ plantas murieron .*por falta de agua\. El suelo está al \d+\s%\./)
  await expect(aftermath).toContainText('Antes de replantar, riega: si no, les pasará lo mismo.')
  await expect(panel.getByText('Sin plantas vivas')).toBeVisible()
  await expect(panel.getByText('Estabilidad')).toBeHidden()
  expect(await living(page)).toBe(0)

  await aftermath.getByRole('button', { name: 'Replantar las mismas' }).click()
  expect(await living(page)).toBeGreaterThan(10)
  await expect(aftermath).toBeHidden()
  await expect(panel.getByRole('button', { name: 'Ecosistema' }).first()).toBeFocused()
  await page.getByRole('button', { name: 'Deshacer' }).click()
  expect(await living(page)).toBe(0)

  await aftermath.getByRole('button', { name: 'Elegir otras plantas' }).click()
  const library = page.getByRole('complementary', { name: 'Biblioteca' })
  await expect(library.getByRole('button', { name: 'Plantas', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(library.getByRole('button', { name: 'Biblioteca' })).toBeFocused()

  const back = aftermath.getByRole('button', { name: 'Volver al día 1' })
  await back.click()
  await aftermath.getByRole('button', { name: 'Cancelar' }).click()
  await expect(back).toBeFocused()
  expect(await living(page)).toBe(0)
  await back.click()
  await aftermath.getByRole('button', { name: 'Reiniciar' }).click()
  await expect(page.getByRole('region', { name: 'Tiempo' })).toContainText('Día 1')
  expect(await living(page)).toBeGreaterThan(10)
  expect(problems).toEqual([])
})

test('si solo ha muerto una parte se sustituye desde la vegetación, sin duplicar el botón en el creativo', async ({ page }) => {
  const problems = await open(page)
  await page.evaluate(() => {
    const { getEco, useStudio } = (window as unknown as { __diorama: { getEco(): { plants: Record<string, object> }; useStudio: { getState(): { setPaused(p: boolean): void; refresh(): void } } } }).__diorama
    useStudio.getState().setPaused(true)
    for (const p of Object.values(getEco().plants).slice(0, 2)) Object.assign(p, { alive: false, health: 0, daysDead: 2 })
    useStudio.getState().refresh()
  })
  const panel = page.getByRole('complementary', { name: 'Ecosistema' })
  const replace = panel.getByRole('button', { name: 'Sustituir las 2 plantas muertas' })
  await expect(replace).toHaveCount(1)
  await expect(panel.locator('[data-aftermath]')).toHaveCount(0)
  await panel.getByRole('button', { name: 'Creativo' }).click()
  await expect(replace).toHaveCount(1)
  await panel.getByRole('group', { name: 'Modo de uso' }).getByRole('button', { name: 'Ecosistema' }).click()
  const before = await living(page)
  await replace.click()
  await expect(replace).toHaveCount(0)
  expect(await living(page)).toBe(before + 2)
  expect(problems).toEqual([])
})
