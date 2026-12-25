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

/** Cuenta lo que se dibuja en cada fotograma: triángulos y si llega algo al lienzo. */
const count = () => {
  const gl = WebGL2RenderingContext.prototype
  const bound = new WeakMap<WebGL2RenderingContext, WebGLFramebuffer | null>()
  const seen = { triangles: 0, shown: false }
  Object.assign(window, { __seen: seen })
  const bind = gl.bindFramebuffer
  gl.bindFramebuffer = function (target, framebuffer) {
    if (target !== gl.READ_FRAMEBUFFER) bound.set(this, framebuffer)
    bind.call(this, target, framebuffer)
  }
  const note = (context: WebGL2RenderingContext, mode: number, vertices: number, copies = 1) => {
    if (mode === gl.TRIANGLES) seen.triangles += (vertices / 3) * copies
    if (!bound.get(context)) seen.shown = true
  }
  const { drawArrays, drawElements, drawArraysInstanced, drawElementsInstanced } = gl
  gl.drawArrays = function (mode, first, n) { note(this, mode, n); drawArrays.call(this, mode, first, n) }
  gl.drawElements = function (mode, n, type, offset) { note(this, mode, n); drawElements.call(this, mode, n, type, offset) }
  gl.drawArraysInstanced = function (mode, first, n, copies) { note(this, mode, n, copies); drawArraysInstanced.call(this, mode, first, n, copies) }
  gl.drawElementsInstanced = function (mode, n, type, offset, copies) { note(this, mode, n, copies); drawElementsInstanced.call(this, mode, n, type, offset, copies) }
}

test('sin tarjeta gráfica, girar y acercar la vista no vuelve a dibujar el terrario ni pierde nitidez', async ({ page }) => {
  test.setTimeout(90_000)
  await page.addInitScript(count)
  await ready(page)
  await page.getByRole('button', { name: 'Explorar ecosistema de demostración' }).click()
  await page.getByRole('button', { name: 'Pausar' }).click()
  // Con la cámara quieta se preparan las vistas de alrededor y después ya no se dibuja nada.
  await page.waitForTimeout(1500)
  await page.waitForFunction(async () => {
    const seen = (window as unknown as { __seen: { triangles: number } }).__seen
    seen.triangles = 0
    await new Promise((done) => setTimeout(done, 600))
    return seen.triangles === 0
  }, null, { timeout: 60_000 })

  /** Mueve la vista una vez por fotograma, como un ratón, y apunta lo que cuesta cada imagen. */
  const move = (kind: 'girar' | 'acercar') => page.evaluate(async (kind) => {
    const { seen, canvas } = { seen: (window as unknown as { __seen: { triangles: number; shown: boolean } }).__seen, canvas: (window as unknown as { __three: { get(): { gl: { domElement: HTMLCanvasElement } } } }).__three.get().gl.domElement }
    const images: number[] = []
    for (let i = 0; i < 40; i++) {
      seen.triangles = 0
      seen.shown = false
      const at = { bubbles: true, cancelable: true, clientX: 640 + (kind === 'girar' ? i * 6 : 0), clientY: 300 }
      canvas.dispatchEvent(kind === 'girar' ? new PointerEvent('pointermove', { ...at, pointerId: 1, pointerType: 'mouse', buttons: 1 }) : new WheelEvent('wheel', { ...at, deltaY: -12 }))
      await new Promise((done) => requestAnimationFrame(done))
      if (seen.shown) images.push(seen.triangles)
    }
    return { images: images.length, usual: images.sort((a, b) => a - b)[Math.floor(images.length * 0.85)]!, sharpness: canvas.width / canvas.clientWidth }
  }, kind)

  await page.mouse.move(640, 300)
  await page.mouse.down()
  const turn = await move('girar')
  await page.mouse.up()
  const zoom = await move('acercar')
  for (const { images, usual, sharpness } of [turn, zoom]) {
    expect(images).toBeGreaterThan(10)
    // El terrario entero son más de 400.000 triángulos; recolocarlo, unos 80.000. Con cada imagen puede ir algún trozo de la vista siguiente, pero nunca ni la mitad.
    expect(usual).toBeLessThan(200_000)
    expect(sharpness).toBeGreaterThanOrEqual(1)
  }
})
