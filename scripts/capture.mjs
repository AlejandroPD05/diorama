// Capturas de la aplicación con GPU real. Uso: node scripts/capture.mjs <carpeta> <guion.json>
// Guion: [{ name, eval?, drag?: [dx, dy], wheel?, wait?, size?: [w, h], clip? }]. `eval` recibe window.__diorama como `d`.
import { mkdirSync, readFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const [dir, file] = process.argv.slice(2)
mkdirSync(dir, { recursive: true })
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const problems = []
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(`${m.type()}: ${m.text()}`))
page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))
await page.goto('http://127.0.0.1:5210')
await page.waitForFunction(() => window.__three)
await page.getByText('Preparando el terrario').waitFor({ state: 'detached', timeout: 15_000 })
if (!process.argv.includes('--bienvenida')) await page.evaluate(() => window.__diorama.useProjects.getState().openDemo())
await page.waitForTimeout(2500)
for (const s of JSON.parse(readFileSync(file, 'utf8'))) {
  if (s.size) await page.setViewportSize({ width: s.size[0], height: s.size[1] })
  if (s.eval) console.log(s.name, JSON.stringify(await page.evaluate(`(async (d) => { ${s.eval} })(window.__diorama)`)) ?? '')
  if (s.drag) {
    await page.mouse.move(720, 420)
    await page.mouse.down()
    await page.mouse.move(720 + s.drag[0], 420 + s.drag[1], { steps: 8 })
    await page.mouse.up()
  }
  if (s.wheel) {
    await page.mouse.move(720, 420)
    for (let i = 0; i < Math.abs(s.wheel); i++) await page.mouse.wheel(0, Math.sign(s.wheel) * 120)
  }
  await page.waitForTimeout(s.wait ?? 2500)
  if (s.name) await page.screenshot({ path: `${dir}/${s.name}.png`, clip: s.clip })
}
console.log('problemas de consola:', problems.length ? [...new Set(problems)] : 'ninguno')
await browser.close()
