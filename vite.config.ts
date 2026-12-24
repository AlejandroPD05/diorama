import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { offline } from './scripts/offline-plugin'

export default defineConfig({
  plugins: [react(), tailwindcss(), offline()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  // Rutas relativas: la misma compilación sirve en la raíz de un dominio y en /diorama/ de GitHub Pages.
  base: './',
  build: { chunkSizeWarningLimit: 1200 },
  test: { include: ['tests/unit/**/*.test.ts', 'tests/unit/**/*.test.tsx'], environment: 'node', testTimeout: 30_000, hookTimeout: 30_000 },
})
