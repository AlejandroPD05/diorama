import '@fontsource/alegreya-sans/latin-400.css'
import '@fontsource/alegreya-sans/latin-500.css'
import '@fontsource/alegreya-sans/latin-700.css'
import '@fontsource-variable/alegreya/wght.css'
import '@fontsource-variable/alegreya/wght-italic.css'
import './ui/styles.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { useEditor } from './state/editor'
import { showcase, useProjects } from './state/projects'
import { clock, getEco, useStudio } from './state/studio'

// Acceso para las pruebas de interacción y la inspección en desarrollo; no existe en producción.
if (import.meta.env.DEV) Object.assign(window, { __diorama: { clock, getEco, useStudio, useEditor, useProjects } })

showcase()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
