// Genera los iconos de la aplicación instalada a partir de public/diorama.svg: node scripts/icons.mjs
import { readFile, writeFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'

const svg = await readFile('public/diorama.svg', 'utf8')
const browser = await chromium.launch()
// Los enmascarables dejan margen: Android recorta hasta el 80 % central.
for (const [name, size, share] of [['icon-192', 192, 1], ['icon-512', 512, 1], ['icon-maskable-512', 512, 0.66], ['apple-touch-icon', 180, 0.78]]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  const paper = share < 1 ? '#e9e4d8' : 'transparent'
  await page.setContent(`<body style="margin:0;height:100vh;display:grid;place-items:center;background:${paper}"><img width="${size * share}" height="${size * share}" src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}"></body>`)
  await page.locator('img').evaluate((img) => img.decode())
  await writeFile(`public/${name}.png`, await page.screenshot({ omitBackground: true }))
  await page.close()
}
await browser.close()
