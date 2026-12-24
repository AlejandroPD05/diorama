// Fotogramas, avance rápido y memoria de GPU con la interfaz real. Requiere el servidor de desarrollo.
// Uso: node scripts/performance.mjs [ancho alto]
import { chromium } from '@playwright/test'

const [width, height] = [Number(process.argv[2] ?? 1440), Number(process.argv[3] ?? 900)]
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width, height } })
await page.goto('http://127.0.0.1:5210')
await page.getByText('Preparando el terrario').waitFor({ state: 'detached', timeout: 40_000 })
await page.getByRole('button', { name: 'Explorar ecosistema de demostración' }).click()
await page.waitForTimeout(2000)

/** Cadencia de fotogramas durante unos segundos: mediana, peor 1 % y tareas largas. */
const frames = (seconds) => page.evaluate(async (ms) => {
  const long = []
  const observer = new PerformanceObserver((l) => long.push(...l.getEntries().map((e) => Math.round(e.duration))))
  observer.observe({ type: 'longtask' })
  const times = []
  await new Promise((done) => {
    let last = performance.now()
    const end = last + ms
    const tick = (now) => {
      times.push(now - last)
      last = now
      if (now < end) requestAnimationFrame(tick)
      else done()
    }
    requestAnimationFrame(tick)
  })
  observer.disconnect()
  times.sort((a, b) => a - b)
  const at = (q) => +times[Math.floor((times.length - 1) * q)].toFixed(1)
  return { fps: Math.round(times.length / (ms / 1000)), medianaMs: at(0.5), p99Ms: at(0.99), tareasLargas: long.length }
}, seconds * 1000)

const state = (code) => page.evaluate(`((d, three) => { ${code} })(window.__diorama, window.__three)`)
const gpu = () => state('const { memory, programs, render } = (three.get?.() ?? three).gl.info; return { geometrias: memory.geometries, texturas: memory.textures, programas: programs.length, llamadas: render.calls, triangulos: render.triangles }')

console.log('1×', await frames(5))
await state('d.useStudio.getState().setSpeed(100)')
await page.waitForTimeout(500)
console.log('100×', await frames(6))
await state('d.useStudio.getState().setSpeed(1)')

const before = await state('return d.getEco().minutes')
const started = Date.now()
await state('d.useStudio.getState().skipDays(30)')
const during = await frames(1)
await page.waitForFunction((goal) => window.__diorama.getEco().minutes >= goal, before + 30 * 1440, { timeout: 60_000 })
console.log('30 días', Date.now() - started, 'ms, mientras tanto', during)

console.log('GPU antes', await gpu())
for (let i = 0; i < 12; i++) {
  await state(`d.useEditor.getState().setContainer(['sphere', 'cylinder', 'box', 'dome'][${i} % 4])`)
  await page.waitForTimeout(250)
}
await page.waitForTimeout(1000)
console.log('GPU tras 12 cambios de recipiente', await gpu())
await browser.close()
