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
  await expect(dialog.getByRole('status')).toHaveText('Se han añadido 17 lecturas. Una fila no se ha entendido y se ha dejado fuera.')

  await dialog.getByRole('button', { name: 'Buscar el ajuste' }).click()
  const errors = dialog.getByRole('table', { name: 'Diferencia media entre el modelo y lo medido' })
  await expect(errors).toBeVisible({ timeout: 90_000 })
  await expect(dialog.getByText('El modelo ajustado se acerca más a tu terrario.')).toBeVisible()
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
