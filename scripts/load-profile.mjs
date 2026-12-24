// Perfil de CPU de la primera carga. Uso: node scripts/load-profile.mjs [url]
import { chromium } from '@playwright/test'

const url = process.argv[2] ?? 'http://127.0.0.1:5210'
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const cdp = await page.context().newCDPSession(page)
await cdp.send('Profiler.enable')
await cdp.send('Profiler.setSamplingInterval', { interval: 1000 })
await cdp.send('Profiler.start')
const began = Date.now()
await page.goto(url)
await page.waitForSelector('canvas', { timeout: 15_000 })
const canvasMs = Date.now() - began
await page.getByText('Preparando el terrario').waitFor({ state: 'detached', timeout: 15_000 })
const readyMs = Date.now() - began
const { profile } = await cdp.send('Profiler.stop')
const self = new Map()
for (const [i, id] of profile.samples.entries()) self.set(id, (self.get(id) ?? 0) + profile.timeDeltas[i] / 1000)
const byFunction = new Map()
for (const n of profile.nodes) {
  const f = n.callFrame
  const key = `${f.functionName || '(anónima)'} ${f.url.split('/').pop().split('?')[0]}:${f.lineNumber + 1}`
  byFunction.set(key, (byFunction.get(key) ?? 0) + (self.get(n.id) ?? 0))
}
console.log({ canvasMs, readyMs })
for (const [k, ms] of [...byFunction].sort((a, b) => b[1] - a[1]).slice(0, 18)) console.log(ms.toFixed(0).padStart(6), k)
await browser.close()
