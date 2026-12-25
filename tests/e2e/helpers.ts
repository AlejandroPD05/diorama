import { expect, type Page } from '@playwright/test'
import type { DioramaDesign } from '../../src/domain/types'

export interface Dev {
  __diorama: { useStudio: { getState(): { design: DioramaDesign; setDesign(d: DioramaDesign): void; setPaused(p: boolean): void; refresh(): void } }; getEco(): { plants: Record<string, { size: number }> } }
  __three: { get(): { camera: { matrixWorldInverse: unknown }; size: { width: number; height: number } } }
}

/** Avisos ajenos que no podemos corregir: ver «Errores conocidos» en EXECUTION_STATE.md. */
const KNOWN = [
  /THREE\.Clock: This module has been deprecated/,
  // Notas de Firefox sobre el interior de Three y de React Three Fiber.
  /incurring lazy initialization/, /Depth texture comparison requests/, /MouseEvent\.moz(Pressure|InputSource) is deprecated/,
]

/** Abre la aplicación en la bienvenida, espera a la escena y recoge los problemas de consola. */
export async function ready(page: Page) {
  const problems: string[] = []
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type()) && !KNOWN.some((k) => k.test(m.text()))) problems.push(m.text())
  })
  page.on('pageerror', (e) => problems.push(e.message))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'DIORAMA' })).toBeVisible()
  await page.getByText('Preparando el terrario').waitFor({ state: 'detached' })
  return problems
}

/** Como `ready`, y además entra en la demostración. */
export async function open(page: Page) {
  const problems = await ready(page)
  await page.getByRole('button', { name: 'Explorar ecosistema de demostración' }).click()
  await expect(page.getByRole('button', { name: 'Observar' })).toBeVisible()
  return problems
}

/** Píxel de la ventana en el que se ve un punto del terreno llano. */
export const at = (page: Page, x: number, z: number, lift = 0) =>
  page.evaluate(async ({ x, z, lift }) => {
    const w = window as unknown as Dev
    const terrain = (await import(/* @vite-ignore */ '/src/domain/terrain.ts' as string)) as { surfaceHeight(d: DioramaDesign, x: number, z: number): number }
    const { camera, size } = w.__three.get() as unknown as { camera: { position: { clone(): { set(x: number, y: number, z: number): { project(c: unknown): { x: number; y: number } } } } }; size: { width: number; height: number } }
    const p = camera.position.clone().set(x, terrain.surfaceHeight(w.__diorama.useStudio.getState().design, x, z) + lift, z).project(camera)
    return { x: ((p.x + 1) / 2) * size.width, y: ((1 - p.y) / 2) * size.height }
  }, { x, z, lift })

export async function clickAt(page: Page, x: number, z: number, lift = 0) {
  const p = await at(page, x, z, lift)
  await page.mouse.move(p.x, p.y)
  await page.mouse.click(p.x, p.y)
}

export async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 12 })
  await page.waitForTimeout(100)
  await page.mouse.up()
}
