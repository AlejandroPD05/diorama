import { expect, test } from '@playwright/test'
import { open, ready } from './helpers'

// El navegador dibuja con el procesador, como con la aceleración por hardware desactivada.
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } })

test('sin tarjeta gráfica lo dice una vez, explica cómo activarla y sigue siendo utilizable', async ({ page }) => {
  await ready(page)
  await expect(page.getByText('Dibujando con el procesador, en calidad ligera.')).toBeVisible()
  await page.getByRole('button', { name: 'Más información' }).click()
  const dialog = page.getByRole('dialog', { name: 'Calidad de la imagen' })
  await dialog.getByText('Sin tarjeta gráfica', { exact: true }).click()
  await expect(dialog.getByText('chrome://settings/system')).toBeVisible()
  await expect(dialog.getByRole('radio', { name: /Automática \(ahora, ligera\)/ })).toBeChecked()
  await dialog.getByRole('button', { name: 'Cerrar' }).click()
  await page.getByRole('button', { name: 'Entendido' }).click()
  await expect(page.getByText('Dibujando con el procesador')).toHaveCount(0)
  await page.reload()
  await page.getByText('Preparando el terrario').waitFor({ state: 'detached' })
  await expect(page.getByText('Dibujando con el procesador')).toHaveCount(0)

  await page.getByRole('button', { name: 'Explorar ecosistema de demostración' }).click()
  await page.getByRole('button', { name: 'Calidad de la imagen', exact: true }).waitFor()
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

interface Light {
  __album: { turnPage(): void; next: { ratio: number; light: { toArray(): number[] } } }
  __images: { ratio: number; minutes: number; landing: boolean; light: number[] }[]
  __diorama: { getEco(): { minutes: number }; useEditor: { getState(): { landing: unknown; startPlacing(variant: string): void; commitDraft(): void } } }
}

/** Apunta cada imagen terminada: su resolución, la hora del terrario y si había algo recién soltado que aún no se veía. */
const watchImages = () => {
  const w = window as unknown as Light
  w.__images = []
  const { turnPage } = w.__album
  w.__album.turnPage = function () {
    w.__images.push({ ratio: this.next.ratio, minutes: w.__diorama.getEco().minutes, landing: w.__diorama.useEditor.getState().landing !== null, light: this.next.light.toArray() })
    turnPage.call(this)
  }
}

test('sin tarjeta gráfica, la imagen sigue al reloj, lo colocado no desaparece y los proyectos se abren al momento', async ({ page }) => {
  test.setTimeout(90_000)
  const problems = await open(page)
  await page.waitForTimeout(3000)
  await page.evaluate(watchImages)
  const images = () => page.evaluate(() => (window as unknown as Light).__images)

  await page.getByRole('button', { name: '100×' }).click()
  await expect.poll(async () => (await images()).length, { timeout: 15_000 }).toBeGreaterThan(5)
  // Antes pasaba más de medio día entre una imagen y la siguiente.
  const raced = await images()
  const steps = raced.slice(1).map((image, i) => image.minutes - raced[i]!.minutes)
  expect(Math.max(...steps)).toBeLessThan(360)
  await page.getByRole('button', { name: 'Pausar' }).click()
  // Con el tiempo detenido se remata con más resolución que la pantalla.
  await expect.poll(async () => (await images()).at(-1)!.ratio, { timeout: 30_000 }).toBeGreaterThan(1)

  // Al terminar un avance, ninguna imagen definida se queda con la luz de otra hora.
  await page.evaluate(() => { (window as unknown as Light).__images = [] })
  await page.getByRole('button', { name: '+1 día' }).click()
  await expect.poll(async () => (await images()).at(-1)?.ratio ?? 0, { timeout: 30_000 }).toBeGreaterThan(1)
  const light = await page.evaluate(async () => {
    const { studio } = (await import(/* @vite-ignore */ '/src/graphics/shared/studio.ts' as string)) as { studio: { uAmbient: { value: { toArray(): number[] } } } }
    return studio.uAmbient.value.toArray()
  })
  for (const image of (await images()).filter((i) => i.ratio >= 1)) image.light.forEach((v, i) => expect(v).toBeCloseTo(light[i]!, 1))

  await page.evaluate(() => {
    const w = window as unknown as Light
    w.__diorama.useEditor.getState().startPlacing('fern')
    w.__images = []
    w.__diorama.useEditor.getState().commitDraft()
  })
  await expect.poll(async () => (await images()).length, { timeout: 15_000 }).toBeGreaterThan(1)
  expect((await images()).map((i) => i.landing).slice(0, 2)).toEqual([true, false])
  await page.keyboard.press('Escape')

  // Tan cerca, la imagen que hay no abarca el terrario: la miniatura se dibuja aparte.
  await page.mouse.move(720, 450)
  for (let i = 0; i < 8; i++) await page.mouse.wheel(0, -120)
  const opened = await page.evaluate(() => new Promise<number>((done) => {
    const start = performance.now()
    const look = () => (document.querySelector('dialog[open] [data-project]') ? done(performance.now() - start) : requestAnimationFrame(look))
    ;[...document.querySelectorAll('button')].find((b) => b.textContent === 'Proyectos' || b.ariaLabel === 'Proyectos')!.click()
    look()
  }))
  expect(opened).toBeLessThan(400)
  await expect(page.getByRole('dialog', { name: 'Proyectos' }).locator('[data-project] img')).toHaveAttribute('src', /^data:image/, { timeout: 15_000 })
  // Nota de rendimiento del navegador al llevar un lienzo sin gráfica a la pantalla.
  expect(problems.filter((p) => !p.includes('GPU stall due to ReadPixels'))).toEqual([])
})
