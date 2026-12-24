// Genera src/assets/catalog/*.webp a partir de los modelos y texturas reales. Requiere el servidor de desarrollo en marcha.
import { writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const ITEMS = {
  fern: ['plant', 1], fittonia: ['plant', 1], creeper: ['plant', 1], broadleaf: ['plant', 1], climber: ['plant', 1],
  ivy: ['plant', 1], oxalis: ['plant', 1], hartstongue: ['plant', 1], sedge: ['plant', 1],
  cactus: ['plant', 1], cereus: ['plant', 1], echeveria: ['plant', 1], haworthia: ['plant', 1], moss: ['moss', 1],
  boulder: ['rock', 1], slab: ['rock', 1], pebbles: ['rock', 1], trunk: ['wood', 1], branch: ['wood', 1], roots: ['wood', 1], pond: ['water', 0.5],
}
const [W, H] = [224, 176]
// Se escriben al final: tocar src/ recarga la página de desarrollo que se está fotografiando.
const shots = new Map()
const save = (name, url) => shots.set(name, Buffer.from(url.split(',')[1], 'base64'))

const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 900, height: 900 } })
await page.goto('http://127.0.0.1:5210')
await page.waitForFunction(() => window.__three)
await page.getByText('Preparando el terrario').waitFor({ state: 'detached', timeout: 15_000 })
if (!process.argv.includes('--bienvenida')) await page.evaluate(() => window.__diorama.useProjects.getState().openDemo())

const swatches = await page.evaluate(async () => {
  const { groundTextures } = await import('/src/graphics/terrain/groundTextures.ts')
  const { GROUND_LAYERS } = await import('/src/graphics/terrain/bakeGround.ts')
  const { data, width } = groundTextures().albedo.image
  return Object.entries(GROUND_LAYERS).map(([name, layer]) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 160, height: 160 })
    const g = canvas.getContext('2d')
    const image = g.createImageData(160, 160)
    for (let y = 0; y < 160; y++) for (let x = 0; x < 160; x++) {
      const from = (layer * width * width + y * width + x) * 4
      image.data.set([data[from], data[from + 1], data[from + 2], 255], (y * 160 + x) * 4)
    }
    g.putImageData(image, 0, 0)
    return [name, canvas.toDataURL('image/webp', 0.85)]
  })
})
for (const [name, url] of swatches) save(name, url)

// Con nombres detrás del comando, solo se rehacen esos modelos.
const wanted = process.argv.slice(2).filter((a) => a in ITEMS)
if (wanted.length) shots.clear()
for (const [variant, [category, scale]] of Object.entries(ITEMS).filter(([v]) => !wanted.length || wanted.includes(v))) {
  await page.evaluate(async ({ variant, category, scale }) => {
    const { digPond } = await import('/src/domain/placement.ts')
    const { useStudio, getEco } = window.__diorama
    const s = useStudio.getState()
    s.setPaused(true)
    s.setEnvironment({ lightIntensity: 1 })
    const terrain = { ...s.design.terrain, heights: s.design.terrain.heights.map(() => 0) }
    const element = { id: `thumb-${variant}`, category, variant, x: 0, z: 0, yOffset: 0, rotation: [0, 0.5, 0], scale, seed: 11 }
    const design = { ...s.design, terrain, elements: [element] }
    s.setDesign(category === 'water' ? { ...design, terrain: digPond(design, element) } : design)
    const plant = getEco().plants[element.id]
    if (plant) Object.assign(plant, { size: 0.9, health: 1, hydration: 1 })
  }, { variant, category, scale })
  await page.waitForTimeout(1500)
  save(variant, await page.evaluate(async ({ W, H, water, margin }) => {
    const { getEco, useStudio } = window.__diorama
    const { elementBounds } = await import('/src/domain/extent.ts')
    const { surfaceHeight } = await import('/src/domain/terrain.ts')
    const { design } = useStudio.getState()
    const { gl, scene, camera, size } = window.__three.get()
    const element = design.elements[0]
    const bounds = elementBounds(element, getEco().plants[element.id])
    const keep = water ? /^terrain$/ : /^(vegetation|hardscape)$/
    const changed = []
    const hide = (o) => { if (o.visible) { o.visible = false; changed.push(o) } }
    const prune = (o) => {
      if (keep.test(o.name)) return true
      let useful = o.isLight === true
      for (const child of o.children) useful = prune(child) || useful
      if (!useful && !(water && o.isMesh && o.parent === scene && o.material?.uniforms?.uRoom)) hide(o)
      return useful
    }
    prune(scene)
    scene.visible = true
    const background = scene.background
    scene.background = null
    const cam = camera.clone()
    const y = surfaceHeight(design, 0, 0)
    const reach = Math.max(bounds.radius, (bounds.height / 2) * (W / H)) * margin
    cam.aspect = W / H
    cam.fov = 24
    cam.updateProjectionMatrix()
    const distance = (reach * H) / W / Math.tan((12 * Math.PI) / 180) + bounds.radius * 0.4
    cam.position.set(0.25, water ? 0.95 : 0.5, 1).normalize().multiplyScalar(distance)
    cam.position.y += y + bounds.height * 0.45
    cam.lookAt(0, y + bounds.height * 0.45, 0)
    const ratio = gl.getPixelRatio()
    gl.setPixelRatio(2)
    gl.setSize(W, H, false)
    gl.setClearColor(0, 0)
    gl.render(scene, cam)
    const shot = Object.assign(document.createElement('canvas'), { width: W, height: H })
    const g = shot.getContext('2d')
    g.imageSmoothingQuality = 'high'
    if (water) {
      // La charca se ve dentro de su hueco, a la sombra: se aclara para que se lea a este tamaño.
      g.filter = 'brightness(1.7) saturate(1.15)'
      g.ellipse(W / 2, H / 2, W * 0.47, H * 0.42, 0, 0, Math.PI * 2)
      g.clip()
    }
    g.drawImage(gl.domElement, 0, 0, W, H)
    gl.setPixelRatio(ratio)
    gl.setSize(size.width, size.height)
    for (const o of changed) o.visible = true
    scene.background = background
    return shot.toDataURL('image/webp', 0.86)
  }, { W, H, water: category === 'water', margin: variant === 'cactus' ? 1.5 : 1.12 }))
}
await browser.close()
for (const [name, data] of shots) writeFileSync(`src/assets/catalog/${name}.webp`, data)
