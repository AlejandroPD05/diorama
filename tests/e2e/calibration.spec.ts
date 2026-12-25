import { readFile } from 'node:fs/promises'
import { expect, type Page, test } from '@playwright/test'
import type { Reading } from '../../src/domain/calibration'
import type { DioramaDesign } from '../../src/domain/types'
import { type Dev, open } from './helpers'

interface Ecology {
  createEcoState(d: DioramaDesign, o: { startMinutes: number; plantSize: number }): object
  advanceEcosystem(s: object, d: DioramaDesign, minutes: number): void
  summarize(s: object, d: DioramaDesign): { airTemperature: number; airHumidity: number; soilMoisture: number }
}
interface Readings {
  localMinutes(year: number, month: number, day: number, hour: number, minute: number): number
  writeReadings(list: Reading[]): string
}

/** Lecturas de un terrario que calienta más y pierde más agua que el modelo, medido cada seis horas durante cuatro días. */
const realReadings = (page: Page) => page.evaluate(async () => {
  const load = (path: string): Promise<Record<string, unknown>> => import(/* @vite-ignore */ path)
  const { createEcoState, advanceEcosystem, summarize } = (await load('/src/ecology/index.ts')) as unknown as Ecology
  const { localMinutes, writeReadings } = (await load('/src/domain/readings.ts')) as unknown as Readings
  const none = { temperature: null, humidity: null, soil: null }
  const { design } = (window as unknown as Dev).__diorama.useStudio.getState()
  const real: DioramaDesign = { ...design, environment: { ...design.environment, ventilation: 0.2 }, calibration: { readings: [], fit: { factors: { warming: 2, evaporation: 1.4, leakage: 2, roomOffset: 1.5 }, before: none, after: none, readings: 0 } } }
  const state = createEcoState(real, { startMinutes: 540, plantSize: 0.6 })
  const start = localMinutes(2026, 5, 14, 9, 0)
  return writeReadings(Array.from({ length: 17 }, (_, i) => {
    if (i > 0) advanceEcosystem(state, real, 360)
    const s = summarize(state, real)
    return { minutes: start + i * 360, temperature: s.airTemperature, humidity: s.airHumidity, soil: s.soilMoisture, water: null }
  }))
})

const calibrationOf = (page: Page) => page.evaluate(() => (window as unknown as Dev).__diorama.useStudio.getState().design.calibration)

test('las lecturas importadas ajustan el modelo, se ve cuánto mejora y se puede retirar', async ({ page }) => {
  test.setTimeout(120_000)
  const problems = await open(page)
  const csv = await realReadings(page)
  await page.getByRole('button', { name: 'Calibrar' }).click()
  const dialog = page.getByRole('dialog', { name: 'Calibrar con mediciones reales' })
  await expect(dialog.getByRole('button', { name: 'Buscar el ajuste' })).toBeDisabled()

  await dialog.locator('[data-readings]').setInputFiles({ name: 'mal.csv', mimeType: 'text/csv', buffer: Buffer.from('hola') })
  await expect(dialog.getByRole('alert')).toContainText('no tiene lecturas')
  await dialog.locator('[data-readings]').setInputFiles({ name: 'terrario.csv', mimeType: 'text/csv', buffer: Buffer.from(`${csv}\r\nmañana;20;50;;`) })
  await expect(dialog.getByRole('status').first()).toHaveText('Se han añadido 17 lecturas. Una fila no se ha entendido y se ha dejado fuera.')

  await dialog.getByRole('button', { name: 'Buscar el ajuste' }).click()
  const errors = dialog.getByRole('table', { name: 'Diferencia media entre el modelo y lo medido' })
  await expect(errors).toBeVisible({ timeout: 90_000 })
  await expect(dialog.getByText('El modelo ajustado se acerca más a tu terrario.', { exact: true })).toBeVisible()
  const [before, after] = await errors.getByRole('row', { name: /Temperatura/ }).getByRole('cell').allInnerTexts().then((t) => t.map((v) => Number(v.replace(',', '.').replace(/[^\d.]/g, ''))))
  expect(after!).toBeLessThan(before! / 2)
  await expect(dialog.locator('figure')).toHaveCount(3)

  await dialog.getByRole('button', { name: 'Usar el modelo ajustado' }).click()
  await expect(dialog.getByText('Este terrario usa el modelo ajustado')).toBeVisible()
  const fitted = await calibrationOf(page)
  expect(fitted!.fit!.factors.warming).toBeGreaterThan(1.2)
  await dialog.getByRole('button', { name: 'Volver al modelo general' }).click()
  expect((await calibrationOf(page))!.fit).toBeNull()
  expect((await calibrationOf(page))!.readings).toHaveLength(17)
  expect(problems).toEqual([])
})

test('las lecturas se anotan a mano, se descargan, se quitan y se guardan con el proyecto', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Calibrar' }).click()
  const dialog = page.getByRole('dialog', { name: 'Calibrar con mediciones reales' })
  await dialog.getByRole('button', { name: 'Anotar' }).click()
  await expect(dialog.getByRole('alert')).toContainText('al menos una medición')
  await dialog.getByLabel('Fecha y hora').fill('2026-05-14T09:30')
  await dialog.getByLabel('Temperatura (°C)').fill('21.4')
  await dialog.getByLabel('Aire (%)').fill('83')
  await dialog.getByRole('button', { name: 'Anotar' }).click()
  await expect(dialog.getByRole('row', { name: /14 may/ })).toContainText('21,4')
  const download = page.waitForEvent('download')
  await dialog.getByRole('button', { name: 'Descargar CSV' }).click()
  expect(await readFile(await (await download).path(), 'utf8')).toContain('2026-05-14 09:30;21,4;83;;')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()
  await page.reload()
  await page.getByRole('button', { name: /Continuar/ }).first().click()
  await expect.poll(async () => (await calibrationOf(page))?.readings.length).toBe(1)
  await page.getByRole('button', { name: 'Calibrar' }).click()
  await dialog.getByRole('button', { name: /Quitar la lectura/ }).click()
  await expect(dialog.getByText('Hacen falta al menos 6 mediciones.')).toBeVisible()
  expect(await calibrationOf(page)).toBeUndefined()
})

test('el ajuste no sobrevive a un cambio de lecturas o de sala, y el activo siempre se puede retirar', async ({ page }) => {
  test.setTimeout(120_000)
  await open(page)
  const csv = await realReadings(page)
  await page.getByRole('button', { name: 'Calibrar' }).click()
  const dialog = page.getByRole('dialog', { name: 'Calibrar con mediciones reales' })
  await dialog.locator('[data-readings]').setInputFiles({ name: 'terrario.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
  const search = dialog.getByRole('button', { name: 'Buscar el ajuste' })
  await search.focus()
  await page.keyboard.press('Enter')
  // El mismo botón pasa a cancelar: quien usa teclado no pierde su sitio.
  await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused()
  await expect(dialog.getByRole('status').filter({ hasText: 'Buscando el ajuste' })).toHaveCount(1)
  const use = dialog.getByRole('button', { name: 'Usar el modelo ajustado' })
  await expect(use).toBeVisible({ timeout: 90_000 })
  await expect(search).toBeFocused()

  const warmer = (degrees: number) => page.evaluate((by) => {
    const { design, setDesign } = (window as unknown as Dev).__diorama.useStudio.getState()
    setDesign({ ...design, environment: { ...design.environment, roomTemperature: design.environment.roomTemperature + by } })
  }, degrees)
  await use.click()
  await warmer(3)
  await expect(dialog.getByText('hay que buscar el ajuste otra vez')).toBeVisible()
  await expect(use).toHaveCount(0)
  await expect(dialog.getByText('Este terrario usa el modelo ajustado')).toBeVisible()

  await search.click()
  await expect(dialog.locator('figure').first()).toBeVisible({ timeout: 90_000 })
  await expect(dialog.getByRole('button', { name: 'Volver al modelo general' })).toBeVisible()
  const bins = dialog.getByRole('button', { name: /Quitar la lectura/ })
  await bins.first().focus()
  await page.keyboard.press('Enter')
  await expect(bins).toHaveCount(16)
  await expect(bins.first()).toBeFocused()
  await expect(dialog.locator('figure')).toHaveCount(0)
})

test('anotar dos veces a la misma hora completa la lectura', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Calibrar' }).click()
  const dialog = page.getByRole('dialog', { name: 'Calibrar con mediciones reales' })
  await dialog.getByLabel('Fecha y hora').fill('2026-05-14T09:30')
  await dialog.getByLabel('Temperatura (°C)').fill('22')
  await dialog.getByRole('button', { name: 'Anotar' }).click()
  await dialog.getByLabel('Riego (ml)').fill('50')
  await dialog.getByRole('button', { name: 'Anotar' }).click()
  expect((await calibrationOf(page))!.readings).toEqual([{ minutes: Date.UTC(2026, 4, 14, 9, 30) / 60_000, temperature: 22, humidity: null, soil: null, water: 0.05 }])
  // Un año a medias no es una fecha: guardarlo dejaría el proyecto sin poder abrirse.
  await dialog.getByLabel('Fecha y hora').fill('0026-05-14T09:30')
  await dialog.getByLabel('Temperatura (°C)').fill('20')
  await dialog.getByRole('button', { name: 'Anotar' }).click()
  expect((await calibrationOf(page))!.readings).toHaveLength(1)
})
