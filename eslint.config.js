import js from '@eslint/js'
import hooks from 'eslint-plugin-react-hooks'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'test-results', 'playwright-report'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  { files: ['**/*.{ts,tsx,mjs,js}'], languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  { files: ['src/**/*.{ts,tsx}'], ...hooks.configs.flat.recommended },
  {
    // Frontera arquitectónica: dominio y ecología no conocen React, Three ni la interfaz.
    files: ['src/core/**', 'src/domain/**', 'src/ecology/**'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          { group: ['react', 'react-dom', 'three', 'three/*', '@react-three/*', 'zustand', '@/ui/*', '@/graphics/*', '@/state/*', '@/persistence/*'],
            message: 'El núcleo ecológico debe ser independiente de React, Three.js y la interfaz.' },
        ],
      }],
      'no-restricted-properties': ['error', { object: 'Math', property: 'random', message: 'Usa core/rng: la simulación debe ser determinista.' }],
    },
  },
)
