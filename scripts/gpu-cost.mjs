// Coste de GPU por partes de la escena (EXT_disjoint_timer_query). Necesita `npm run dev` en marcha.
import { chromium } from '@playwright/test'

const [width, height, dpr] = (process.argv[2] ?? '1440x900@1').split(/[x@]/).map(Number)
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: dpr })
const began = Date.now()
await page.goto('http://127.0.0.1:5210')
await page.getByText('Preparando el terrario').waitFor({ state: 'detached', timeout: 15_000 })
const loadMs = Date.now() - began
await page.evaluate(() => window.__diorama.useProjects.getState().openDemo())
await page.waitForTimeout(1500)
const result = await page.evaluate(async () => {
  const { gl, scene, camera } = window.__three.get()
  const c = gl.getContext()
  const ext = c.getExtension('EXT_disjoint_timer_query_webgl2')
  const measure = async () => {
    const samples = []
    for (let i = 0; i < 24; i++) {
      const q = c.createQuery()
      c.beginQuery(ext.TIME_ELAPSED_EXT, q)
      gl.render(scene, camera)
      c.endQuery(ext.TIME_ELAPSED_EXT)
      while (!c.getQueryParameter(q, c.QUERY_RESULT_AVAILABLE)) await new Promise((r) => setTimeout(r, 1))
      samples.push(c.getQueryParameter(q, c.QUERY_RESULT) / 1e6)
      c.deleteQuery(q)
    }
    return +samples.sort((a, b) => a - b)[12].toFixed(2)
  }
  const out = { completo: await measure() }
  gl.shadowMap.autoUpdate = false
  out['sin sombras'] = await measure()
  gl.shadowMap.autoUpdate = true
  for (const [i, o] of scene.children.entries()) {
    if (o.isLight || !o.visible) continue
    o.visible = false
    const names = []
    o.traverse((x) => x.isMesh && names.length < 3 && names.push(x.name || x.material?.type))
    out[`sin ${i} ${o.name} ${names.join('/')}`] = await measure()
    o.visible = true
  }
  return out
})
console.log(JSON.stringify({ loadMs, ...result }, null, 1))
await browser.close()
