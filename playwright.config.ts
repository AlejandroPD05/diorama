import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  // Con el equipo ocupado, un salto de siete días tarda más de los 5 s de serie.
  expect: { timeout: 15_000 },
  fullyParallel: true,
  workers: 3,
  use: {
    baseURL: 'http://127.0.0.1:5210',
    viewport: { width: 1440, height: 900 },
    // WebGL por GPU real: sin esto Chromium headless cae a SwiftShader y los tiempos no son representativos.
    launchOptions: { args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] },
  },
  webServer: { command: 'npm run dev', url: 'http://127.0.0.1:5210', reuseExistingServer: true, timeout: 60_000 },
})
