import { readFile } from 'node:fs/promises'
import { expect, type Page, test } from '@playwright/test'
import type { DioramaDesign } from '../../src/domain/types'
import { type Dev, open, ready } from './helpers'

const designOf = (page: Page): Promise<DioramaDesign> => page.evaluate(() => (window as unknown as Dev).__diorama.useStudio.getState().design)

test('la fotografía es un PNG grande de la escena, sin alterar la vista', async ({ page }) => {
  const problems = await open(page)
  const canvas = () => page.evaluate(() => {
    const c = document.querySelector('canvas')!
    return [c.width, c.height, c.style.width]
  })
  const before = await canvas()
  for (const from of ['estudio', 'observando']) {
    if (from === 'observando') await page.getByRole('button', { name: 'Observar' }).click()
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Fotografiar' }).last().click()
    const file = await download
    expect(file.suggestedFilename()).toBe('Bosque tropical, día 1.png')
    const png = await readFile(await file.path())
    expect(png.subarray(1, 4).toString()).toBe('PNG')
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([3840, 2400])
    // Una imagen vacía o de un solo color pesaría mucho menos.
    expect(png.length).toBeGreaterThan(1_500_000)
    if (from === 'observando') await expect(page.getByText('Fotografía descargada.')).toBeVisible()
    expect(await canvas()).toEqual(before)
  }
  expect(problems).toEqual([])
})

test('el historial se descarga con las cifras que se ven', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: '+1 día' }).click()
  await page.getByRole('button', { name: 'Pausar' }).click()
  await page.getByRole('button', { name: 'Historial' }).click()
  await page.getByRole('button', { name: '24 horas' }).click()
  const shown = await page.locator('figure[data-metric="temperature"] figcaption span').last().innerText()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Descargar en CSV' }).click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/^Bosque tropical hasta el día \d\.csv$/)
  const rows = (await readFile(await file.path(), 'utf8')).split('\r\n')
  expect(rows[0]).toContain('temperatura (°C);humedad del aire (%)')
  expect(rows.at(-1)!.split(';')[2]).toBe(shown.replace(/[^\d,]/g, ''))
})

test('un enlace reproduce el terrario en otro navegador', async ({ page, browser }) => {
  await open(page)
  await page.evaluate(() => {
    const { design, setDesign } = (window as unknown as Dev).__diorama.useStudio.getState()
    setDesign({ ...design, elements: design.elements.slice(0, 7), environment: { ...design.environment, roomTemperature: 19 } })
  })
  await page.getByRole('button', { name: 'Proyectos' }).click()
  await page.getByRole('button', { name: 'Compartir Bosque tropical con un enlace' }).click()
  const link = await page.getByLabel('Enlace para compartir').inputValue()
  const original = await designOf(page)

  const other = await browser.newContext()
  const guest = await other.newPage()
  await guest.goto(link)
  await guest.getByText('Preparando el terrario').waitFor({ state: 'detached' })
  await guest.getByRole('button', { name: /Abrir Bosque tropical/ }).click()
  const received = await designOf(guest)
  expect(received.elements.map((e) => [e.id, e.variant])).toEqual(original.elements.map((e) => [e.id, e.variant]))
  received.elements.forEach((e, i) => expect(Math.hypot(e.x - original.elements[i]!.x, e.z - original.elements[i]!.z)).toBeLessThan(0.002))
  expect(received.environment).toEqual(original.environment)
  expect(new URL(guest.url()).hash).toBe('')
  await guest.reload()
  await expect(guest.getByRole('button', { name: /Continuar con Bosque tropical/ })).toBeVisible()
  await other.close()
})

test('un enlace roto se explica, y pegarlo con un proyecto abierto no lo pierde', async ({ page }) => {
  const problems = await ready(page)
  await page.evaluate(() => { location.hash = '#terrario=roto' })
  await expect(page.getByRole('alert')).toContainText('El enlace está incompleto')
  await page.getByRole('button', { name: 'Explorar ecosistema de demostración' }).click()
  await page.evaluate(() => { location.hash = '#terrario=roto' })
  await expect(page.getByRole('alert')).toContainText('El enlace está incompleto')
  await expect(page.getByRole('button', { name: /Continuar con Bosque tropical/ })).toBeVisible()
  expect(problems).toEqual([])
})

test('el sonido está apagado hasta que se pide, y se recuerda', async ({ page }) => {
  await page.addInitScript(() => {
    const Original = window.AudioContext
    const made: AudioContext[] = []
    window.AudioContext = class extends Original {
      constructor() {
        super()
        made.push(this)
      }
    }
    Object.assign(window, { __audio: made })
  })
  const states = () => page.evaluate(() => (window as unknown as { __audio: AudioContext[] }).__audio.map((c) => c.state))
  const problems = await open(page)
  const button = page.getByRole('button', { name: 'Sonido ambiental' })
  await expect(button).toHaveAttribute('aria-pressed', 'false')
  expect(await states()).toEqual([])
  await button.click()
  await expect(button).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(states).toEqual(['running'])
  await page.reload()
  await page.getByRole('button', { name: /Continuar con/ }).click()
  await expect(button).toHaveAttribute('aria-pressed', 'true')
  await button.click()
  await expect(button).toHaveAttribute('aria-pressed', 'false')
  expect(problems).toEqual([])
})

test('la guía no pisa la barra de herramientas en ningún ancho de escritorio', async ({ page }) => {
  await open(page)
  for (const width of [1024, 1200, 1366, 1440, 1500, 1599, 1600, 1920]) {
    await page.setViewportSize({ width, height: 900 })
    const guide = (await page.getByRole('region', { name: 'Guía' }).boundingBox())!
    const bar = (await page.getByRole('button', { name: 'Proyectos' }).locator('..').boundingBox())!
    expect.soft(guide.x + guide.width < bar.x || guide.y >= bar.y + bar.height, `a ${width} px`).toBe(true)
  }
})

test('un enlace que llega con el historial abierto no lo deja encima del terrario nuevo', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Proyectos' }).click()
  await page.getByRole('button', { name: 'Compartir Bosque tropical con un enlace' }).click()
  const link = await page.getByLabel('Enlace para compartir').inputValue()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Historial' }).click()
  await expect(page.getByRole('dialog', { name: /Historial/ })).toBeVisible()
  await page.evaluate((hash) => { location.hash = hash }, new URL(link).hash)
  await page.getByRole('button', { name: /Abrir Bosque tropical/ }).click()
  await expect(page.getByRole('button', { name: 'Observar' })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('las gotas suenan una vez por riego, y no al volver a un terrario ya regado', async ({ page }) => {
  await page.addInitScript(() => {
    window.AudioContext = class extends window.AudioContext {}
    Object.assign(window, { __poured: [] })
  })
  await open(page)
  await page.evaluate(async () => {
    const { AmbiencePlayer } = (await import(/* @vite-ignore */ '/src/audio/player.ts' as string)) as { AmbiencePlayer: { prototype: { shower(l: number): void } } }
    AmbiencePlayer.prototype.shower = (l) => { (window as unknown as { __poured: number[] }).__poured.push(l) }
  })
  const poured = () => page.evaluate(() => (window as unknown as { __poured: number[] }).__poured.reduce((a, b) => a + b, 0))
  const water = (liters: number) => page.evaluate(async (l) => {
    const { useStudio } = (await import(/* @vite-ignore */ '/src/state/studio.ts' as string)) as { useStudio: { getState(): { act(a: object): void } } }
    useStudio.getState().act({ type: 'water', liters: l })
  }, liters)
  await page.getByRole('button', { name: 'Sonido ambiental' }).click()
  await page.waitForTimeout(600)
  await water(0.1)
  await expect.poll(poured).toBeCloseTo(0.1)
  await water(0.2)
  await expect.poll(poured).toBeCloseTo(0.3)
  await page.getByRole('button', { name: 'Proyectos' }).click()
  await page.getByRole('button', { name: 'Nuevo', exact: true }).click()
  await page.getByRole('button', { name: /Continuar con/ }).click()
  await page.waitForTimeout(1200)
  expect(await poured()).toBeCloseTo(0.3)
})
