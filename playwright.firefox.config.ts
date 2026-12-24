import { defineConfig } from '@playwright/test'
import base from './playwright.config'

/** El recorrido de aceptación en Firefox. La primera carga compila los shaders y tarda unos 13 s. */
export default defineConfig({
  ...base,
  testMatch: 'acceptance.spec.ts',
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:5210', viewport: { width: 1440, height: 900 }, browserName: 'firefox' },
})
