import { expect, test } from '@playwright/test'
import { ready } from './helpers'

// El navegador dibuja con el procesador, como con la aceleración por hardware desactivada.
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } })

test('sin tarjeta gráfica avisa, explica cómo arreglarlo y sigue siendo utilizable', async ({ page }) => {
  await ready(page)
  await expect(page.getByText('Tu navegador no está usando la tarjeta gráfica')).toBeVisible()
  await page.getByRole('button', { name: 'Cómo arreglarlo' }).click()
  const dialog = page.getByRole('dialog', { name: 'Calidad de la imagen' })
  await expect(dialog.getByText('chrome://settings/system')).toBeVisible()
  await expect(dialog.getByRole('radio', { name: /Automática \(ahora, ligera\)/ })).toBeChecked()
  await dialog.getByRole('button', { name: 'Cerrar' }).click()

  await page.getByRole('button', { name: 'Explorar ecosistema de demostración' }).click()
  await page.getByRole('button', { name: 'Calidad de la imagen: la tarjeta gráfica no se está usando' }).waitFor()
  await page.waitForTimeout(3000)
  // Con el terrario en marcha y la cámara quieta, la página responde: antes daba un fotograma por segundo.
  const fps = await page.evaluate(async () => {
    let n = 0
    const start = performance.now()
    await new Promise<void>((done) => {
      const tick = () => {
        n++
        if (performance.now() - start < 3000) requestAnimationFrame(tick)
        else done()
      }
      requestAnimationFrame(tick)
    })
    return n / 3
  })
  expect(fps).toBeGreaterThan(20)
})

test('sin tarjeta gráfica, acercar la vista no pixela el terrario ni lo vuelve a dibujar en cada paso', async ({ page }) => {
  await ready(page)
  await page.getByRole('button', { name: 'Explorar ecosistema de demostración' }).click()
  await page.getByRole('button', { name: 'Pausar' }).click()
  await page.waitForTimeout(3000)
  const seen = () => page.evaluate(() => {
    const { gl } = (window as unknown as { __three: { get(): { gl: { domElement: HTMLCanvasElement; info: { render: { triangles: number } } } } } }).__three.get()
    return { sharpness: gl.domElement.width / gl.domElement.clientWidth, triangles: gl.info.render.triangles }
  })
  await page.mouse.move(640, 300)
  const steps = []
  for (let i = 0; i < 4; i++) {
    await page.mouse.wheel(0, -60)
    await page.waitForTimeout(100)
    steps.push(await seen())
  }
  for (const step of steps) expect(step.sharpness).toBeGreaterThanOrEqual(1)
  // Lo último dibujado en cada paso es la imagen recolocada: dos triángulos.
  for (const step of steps) expect(step.triangles).toBe(2)
})
