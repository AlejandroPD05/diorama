// Comprueba la compilación publicada: se abre en /diorama/, el servidor falla y después se apaga, y debe seguir funcionando.
// Uso: npm run build && node scripts/offline.mjs
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { chromium } from '@playwright/test'

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json' }
let failing = false
const server = createServer(async (request, response) => {
  if (failing) return response.writeHead(503).end('caído')
  const path = new URL(request.url, 'http://x').pathname
  const file = path.startsWith('/diorama/') ? path.slice(9) || 'index.html' : ''
  try {
    const content = await readFile(`dist/${file}`)
    response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(content)
  } catch {
    response.writeHead(404).end()
  }
}).listen(5298, '127.0.0.1')

const problems = []
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const url = 'http://127.0.0.1:5298/diorama/'
const visit = async () => {
  const page = await context.newPage()
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
  page.on('pageerror', (e) => problems.push(e.message))
  await page.goto(url)
  await page.getByText('Preparando el terrario').waitFor({ state: 'detached', timeout: 60_000 })
  return page
}

const first = await visit()
await first.evaluate(() => navigator.serviceWorker.ready)
const session = await context.newCDPSession(first)
const { errors } = await session.send('Page.getAppManifest')
if (errors.length) problems.push(...errors.map((e) => `manifiesto: ${e.message}`))
const { installabilityErrors } = await session.send('Page.getInstallabilityErrors')
problems.push(...installabilityErrors.map((e) => `instalación: ${e.errorId}`).filter((e) => !/in-incognito/.test(e)))
await first.close()

failing = true
await (await visit()).close()

server.closeAllConnections()
await new Promise((done) => server.close(done))
const page = await visit()
await page.getByRole('button', { name: 'Explorar ecosistema de demostración' }).click()
await page.getByRole('button', { name: '+1 día' }).click()
await page.getByText('Día 2', { exact: true }).waitFor()
await page.getByRole('button', { name: 'Experimentación' }).click()
await page.getByRole('button', { name: '¿Y si…?' }).click()
await page.getByRole('button', { name: 'Calcular' }).click()
await page.locator('dialog figure').first().waitFor({ timeout: 30_000 })
await page.evaluate(() => document.fonts.ready)
const fonts = await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'error').length)
if (fonts) problems.push(`${fonts} fuentes sin cargar`)
if (process.argv[2]) await page.screenshot({ path: process.argv[2] })
await browser.close()
console.log(problems.length ? problems : 'Funciona sin conexión')
process.exitCode = problems.length ? 1 : 0
