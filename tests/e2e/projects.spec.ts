import { expect, test, type Page } from '@playwright/test'
import { ready } from './helpers'

interface Dev {
  __diorama: { useStudio: { getState(): { design: unknown; snapshot: { minutes: number } } }; getEco(): unknown }
}
const live = (page: Page) =>
  page.evaluate(() => {
    const d = (window as unknown as Dev).__diorama
    return JSON.stringify([d.useStudio.getState().design, d.getEco()])
  })

const status = (page: Page) => page.getByText(/^Guardado a las/)

test('crear un terrario desde cero siguiendo la guía, cerrar y recuperarlo exacto', async ({ page, context }) => {
  const problems = await ready(page)
  await page.getByRole('button', { name: 'Crear un nuevo ecosistema' }).click()
  await page.getByRole('button', { name: 'Cilindro' }).click()
  const guide = page.getByRole('region', { name: 'Guía' })
  await expect(guide).toContainText('1 de 3')
  await guide.getByRole('button', { name: 'Ver sustratos' }).click()
  const library = page.getByRole('complementary', { name: 'Biblioteca' })
  await library.getByRole('button', { name: 'Grava', exact: true }).click()
  await library.getByRole('button', { name: 'Tierra', exact: true }).click()
  await expect(guide).toContainText('2 de 3')
  await guide.getByRole('button', { name: 'Ver plantas' }).click()
  await library.getByRole('button', { name: 'Helecho' }).press('Enter')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Escape')
  await expect(guide).toContainText('3 de 3')
  await guide.getByRole('button', { name: 'Empezar' }).click()
  await expect(guide).toBeHidden()
  await page.getByRole('button', { name: '+1 día' }).click()
  await expect(page.getByText('Día 2')).toBeVisible()
  await page.getByRole('button', { name: 'Pausar' }).click()
  await page.getByRole('textbox', { name: 'Nombre del proyecto' }).fill('Helechal')
  await page.keyboard.press('Enter')
  const before = await live(page)

  // Se cierra sin esperar al autoguardado.
  await page.close({ runBeforeUnload: true })
  const again = await context.newPage()
  await ready(again)
  await again.getByRole('button', { name: /Continuar con Helechal/ }).click()
  await expect(again.getByRole('button', { name: 'Reanudar' })).toBeVisible()
  expect(await live(again)).toBe(before)
  expect(problems).toEqual([])
})

test('el indicador pasa por «sin guardar» y vuelve solo a «guardado»', async ({ page }) => {
  await ready(page)
  await page.getByRole('button', { name: /demostración/ }).click()
  await expect(status(page)).toBeVisible()
  await page.getByRole('button', { name: 'Regar' }).click()
  await expect(page.getByText('Cambios sin guardar')).toBeVisible()
  await expect(status(page)).toBeVisible({ timeout: 3000 })
})

test('duplicar, renombrar, abrir, reiniciar y eliminar desde el diálogo', async ({ page }) => {
  const problems = await ready(page)
  await page.getByRole('button', { name: /demostración/ }).click()
  await page.getByRole('button', { name: '+7 días' }).click()
  await expect(page.getByText('Día 8')).toBeVisible()
  await page.getByRole('button', { name: 'Proyectos' }).click()
  const dialog = page.getByRole('dialog', { name: 'Proyectos' })
  await dialog.getByRole('button', { name: 'Duplicar Bosque tropical', exact: true }).click()
  await dialog.getByRole('button', { name: 'Cambiar el nombre de Bosque tropical (copia)' }).click()
  await dialog.getByRole('textbox').fill('Segundo')
  await page.keyboard.press('Enter')
  await dialog.getByRole('button', { name: 'Abrir Segundo' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('textbox', { name: 'Nombre del proyecto' })).toHaveValue('Segundo')
  await expect(page.getByText('Día 8')).toBeVisible()

  await page.getByRole('button', { name: 'Proyectos' }).click()
  await dialog.getByRole('button', { name: 'Reiniciar Segundo' }).click()
  await dialog.getByRole('button', { name: 'Reiniciar', exact: true }).click()
  await expect(page.getByText('Día 1', { exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Proyectos' }).click()
  await dialog.getByRole('button', { name: 'Eliminar Segundo' }).click()
  await dialog.getByRole('button', { name: 'Cancelar' }).click()
  await dialog.getByRole('button', { name: 'Eliminar Segundo' }).click()
  await dialog.getByRole('button', { name: 'Eliminar', exact: true }).click()
  await expect(dialog.getByText('Segundo')).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: /Continuar con Bosque tropical/ })).toBeVisible()
  expect(problems).toEqual([])
})

test('dos pestañas con el mismo proyecto no se pisan', async ({ page, context }) => {
  await ready(page)
  await page.getByRole('button', { name: /demostración/ }).click()
  await page.getByRole('button', { name: 'Pausar' }).click()
  await expect(status(page)).toBeVisible()
  const other = await context.newPage()
  await ready(other)
  await other.getByRole('button', { name: /Continuar/ }).click()
  await other.getByRole('button', { name: 'Regar' }).click()
  await expect(status(other)).toBeVisible()
  await page.bringToFront()
  await page.getByRole('button', { name: 'Regar' }).click()
  await expect(page.getByText('Otra pestaña ha cambiado este proyecto.')).toBeVisible()
  await page.getByRole('button', { name: 'Guardar lo mío como copia' }).click()
  await expect(status(page)).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Nombre del proyecto' })).toHaveValue('Bosque tropical (copia)')
})

test('Ctrl+S y cerrar guardan también lo que se está escribiendo', async ({ page, context }) => {
  await ready(page)
  await page.getByRole('button', { name: /demostración/ }).click()
  const name = page.getByRole('textbox', { name: 'Nombre del proyecto' })
  const stored = () => page.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith('diorama.project.')).map(([, v]) => (JSON.parse(v) as { name: string }).name))
  await name.fill('Selva')
  await page.keyboard.press('Control+s')
  expect(await stored()).toEqual(['Selva'])
  await name.fill('Bruma')
  await page.close({ runBeforeUnload: true })
  const again = await context.newPage()
  await ready(again)
  // El foco inicial está en continuar: basta con Intro.
  await expect(again.getByRole('button', { name: /Continuar con Bruma/ })).toBeFocused()
  await again.keyboard.press('Enter')
  await expect(again.getByRole('textbox', { name: 'Nombre del proyecto' })).toHaveValue('Bruma')
})

test('el diálogo se queda con el teclado y no pierde el foco', async ({ page }) => {
  await ready(page)
  await page.getByRole('button', { name: /demostración/ }).click()
  await page.getByRole('button', { name: 'Pausar' }).click()
  await page.evaluate(() => (window as unknown as { __diorama: { useEditor: { getState(): { select(id: string): void } } } }).__diorama.useEditor.getState().select('demo-4'))
  await page.getByRole('button', { name: 'Proyectos' }).click()
  const dialog = page.getByRole('dialog', { name: 'Proyectos' })
  const before = await live(page)
  await dialog.getByRole('button', { name: 'Eliminar Bosque tropical' }).click()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowRight')
  expect(await live(page)).toBe(before)
  await page.keyboard.press('Enter')
  await expect(dialog.getByRole('button', { name: 'Eliminar Bosque tropical' })).toBeFocused()

  await dialog.getByRole('button', { name: 'Cambiar el nombre de Bosque tropical' }).click()
  const box = (await dialog.getByRole('textbox').boundingBox())!
  await page.mouse.move(box.x + 60, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(20, box.y + box.height / 2, { steps: 4 })
  await page.mouse.up()
  await expect(dialog).toBeVisible()
})
