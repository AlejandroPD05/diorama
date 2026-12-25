import { expect, test, type Page } from '@playwright/test'
import type { DioramaDesign } from '../../src/domain/types'
import { clickAt, at, drag, ready } from './helpers'

interface Dev { __diorama: { useStudio: { getState(): { design: DioramaDesign } }; getEco(): { minutes: number; plants: Record<string, { size: number; alive: boolean; health: number }> } } }

const design = (page: Page) => page.evaluate(() => (window as unknown as Dev).__diorama.useStudio.getState().design)
const eco = (page: Page) => page.evaluate(() => JSON.parse(JSON.stringify((window as unknown as Dev).__diorama.getEco())) as ReturnType<Dev['__diorama']['getEco']>)

/** El recorrido de docs/SPECIFICATION.md §23, solo con lo que tiene a mano el usuario. Leer el estado sirve para comprobar, nunca para actuar. */
test('los veinte pasos de aceptación', async ({ page, context }, info) => {
  test.setTimeout(120_000)
  const shot = async (name: string, on = page) => info.attach(name, { body: await on.screenshot(), contentType: 'image/png' })
  const library = page.getByRole('complementary', { name: 'Biblioteca' })
  const panel = page.getByRole('complementary', { name: 'Ecosistema' })
  const day = (n: number) => expect(page.getByText(`Día ${n}`, { exact: true })).toBeVisible({ timeout: 40_000 })
  let problems: string[] = []

  await test.step('1–3. Abrir, crear un terrario y elegir recipiente', async () => {
    problems = await ready(page)
    page.setDefaultTimeout(10_000)
    await page.getByRole('button', { name: 'Crear un nuevo ecosistema' }).click()
    await page.getByRole('button', { name: 'Cilindro' }).click()
    expect((await design(page)).container).toBe('cylinder')
  })

  await test.step('4. Añadir capas de sustrato', async () => {
    await library.getByRole('button', { name: 'Sustratos' }).click()
    for (const material of ['Grava', 'Arena', 'Tierra', 'Mantillo', 'Mantillo', 'Tierra']) await library.getByTitle(/./).filter({ hasText: material }).click()
    expect((await design(page)).substrate.map((l) => l.material)).toEqual(['gravel', 'sand', 'soil', 'organic', 'organic', 'soil'])
  })

  const place = async (category: string, item: string, spots: [number, number][]) => {
    await library.getByRole('group', { name: 'Categoría' }).getByRole('button', { name: category }).click()
    await library.locator('[data-catalog]').filter({ hasText: item }).click()
    for (const [x, z] of spots) {
      const before = (await design(page)).elements.length
      await clickAt(page, x, z)
      await expect.poll(async () => (await design(page)).elements.length, `${item} en ${x}, ${z}`).toBe(before + 1)
    }
    await page.getByRole('button', { name: 'Terminar' }).click()
  }
  await test.step('5–6. Colocar musgo, plantas, rocas, madera y agua', async () => {
    await place('Rocas', 'Roca', [[0.55, 0.15]])
    await place('Madera y raíces', 'Rama', [[-0.35, -0.35]])
    await place('Agua', 'Charca', [[0.1, 0.75]])
    await place('Musgos', 'Musgo', [[-0.5, 0.55], [0.65, 0.65]])
    await place('Plantas', 'Helecho', [[-0.7, 0.05]])
    await place('Plantas', 'Fittonia', [[0, 0.3]])
    await shot('6 construido')
  })

  await test.step('7. Mover, rotar y transformar', async () => {
    const rock = async () => (await design(page)).elements.find((e) => e.category === 'rock')!
    const before = await rock()
    await clickAt(page, before.x, before.z, 0.1)
    await expect(page.getByRole('heading', { name: 'Elemento seleccionado' })).toBeVisible()
    // La roca nace con un giro al azar y su tirador puede quedar delante: se agarra por donde se ve la roca.
    const centre = await at(page, before.x, before.z, 0.1)
    const goal = await at(page, 0.5, -0.12, 0.1)
    const shift = await page.evaluate(({ x, y }) => [0, -24, 24].find((d) => document.elementFromPoint(x + d, y)?.tagName === 'CANVAS'), centre)
    await drag(page, { x: centre.x + shift!, y: centre.y }, { x: goal.x + shift!, y: goal.y })
    await expect.poll(async () => (await rock()).z).toBeLessThan(before.z - 0.1)
    await panel.getByRole('slider', { name: 'Giro' }).press('PageUp')
    await panel.getByRole('slider', { name: 'Tamaño' }).press('ArrowRight')
    const after = await rock()
    expect(after.rotation[1]).not.toBe(before.rotation[1])
    expect(after.scale).toBeGreaterThan(before.scale)
    await page.keyboard.press('Escape')
  })

  const reading = async (name: string) => (await panel.getByRole('group', { name, exact: true }).innerText())
  await test.step('8–10. Mirar, regar y cambiar las condiciones', async () => {
    const dry = await reading('Humedad del sustrato')
    await panel.getByRole('slider', { name: /^Riego/ }).press('End')
    await panel.getByRole('button', { name: 'Regar' }).click()
    await expect.poll(() => reading('Humedad del sustrato')).not.toBe(dry)
    await panel.getByRole('button', { name: 'Elegir dónde' }).click()
    await clickAt(page, -0.6, 0.4)
    await page.getByRole('button', { name: 'Terminar' }).click()
    await panel.getByRole('slider', { name: /^Temperatura de la sala/ }).press('ArrowRight')
    expect((await design(page)).environment.roomTemperature).toBeGreaterThan(22)
  })

  const start = await eco(page)
  const cold = await reading('Temperatura del aire')
  await test.step('11–12. Poner en marcha y acelerar', async () => {
    const resume = page.getByRole('button', { name: 'Reanudar' })
    if (await resume.isVisible()) await resume.click()
    await page.getByRole('button', { name: '100×' }).click()
    await expect.poll(async () => (await eco(page)).minutes, { timeout: 20_000 }).toBeGreaterThan(start.minutes + 100)
    await page.getByRole('button', { name: '1×', exact: true }).click()
  })

  await test.step('13–14. Cambian la humedad y la temperatura, y crecen las plantas', async () => {
    await page.getByRole('button', { name: '+7 días' }).click()
    await day(8)
    await page.getByRole('button', { name: 'Pausar' }).click()
    expect(await reading('Temperatura del aire')).not.toBe(cold)
    const now = await eco(page)
    const grown = Object.entries(now.plants).filter(([id, p]) => p.alive && p.size > start.plants[id]!.size)
    expect(grown.length).toBeGreaterThan(0)
    await shot('14 una semana después')
  })

  await test.step('14–15. Con calor extremo se deterioran, mueren y se descomponen', async () => {
    await panel.getByRole('slider', { name: /^Temperatura de la sala/ }).press('End')
    // El avance se para ante cada problema grave: se sigue hasta el día pedido.
    const reach = (n: number) => expect(async () => {
      const more = page.getByRole('button', { name: 'Seguir' })
      if (await more.isVisible()) await more.click()
      await expect(page.getByText(`Día ${n}`, { exact: true })).toBeVisible({ timeout: 1000 })
    }).toPass({ timeout: 40_000 })
    for (const n of [15, 22]) {
      await page.getByRole('button', { name: '+7 días' }).click()
      await reach(n)
    }
    // Mueren hacia los catorce días de calor, según cómo hayan quedado colocadas: si aún resisten, se sigue día a día.
    const dead = async () => Object.values((await eco(page)).plants).some((p) => !p.alive)
    for (let n = 23; n <= 29 && !(await dead()); n++) {
      await page.getByRole('button', { name: '+1 día' }).click()
      await reach(n)
    }
    await expect.poll(dead).toBe(true)
    await expect(panel.locator('[data-diagnosis=decomposing]')).toBeVisible()
    await shot('15 deterioro')
  })

  await test.step('16. Consultar diagnósticos y gráficos', async () => {
    await panel.locator('[data-diagnosis=decomposing] summary').click()
    await expect(panel.locator('[data-diagnosis=decomposing]').getByRole('button', { name: /^Ver (la planta|una de ellas)$/ })).toBeVisible()
    await page.getByRole('button', { name: 'Historial' }).click()
    const history = page.getByRole('dialog', { name: 'Historial' })
    await history.getByRole('button', { name: '30 días' }).click()
    await expect(history.locator('figure').first()).toBeVisible()
    await expect(history.getByText('Riego de 420 ml')).toBeVisible()
    await shot('16 historial')
    await page.keyboard.press('Escape')
  })

  let saved: unknown
  let label = ''
  await test.step('17–18. Guardar y cerrar', async () => {
    await page.getByRole('button', { name: 'Guardar' }).click()
    await expect(page.getByText(/^Guardado a las/)).toBeVisible()
    label = await page.getByText(/^Día \d+$/).innerText()
    saved = { design: await design(page), eco: await eco(page) }
    expect(problems).toEqual([])
    await page.close()
  })

  await test.step('19–20. Volver a abrir y recuperar el proyecto', async () => {
    const again = await context.newPage()
    const later = await ready(again)
    await again.getByRole('button', { name: /^Continuar con/ }).click()
    await expect(again.getByText(label, { exact: true })).toBeVisible()
    expect({ design: await design(again), eco: await eco(again) }).toEqual(saved)
    await again.waitForTimeout(800)
    await shot('20 recuperado', again)
    expect(later).toEqual([])
  })
})
