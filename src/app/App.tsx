import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { startAutosave, useProjects } from '@/state/projects'
import { fileName } from '@/persistence/file'
import { useEditor } from '@/state/editor'
import { startSound } from '@/state/sound'
import { startSimulation, useStudio } from '@/state/studio'
import { download } from '@/ui/download'
import { dayNumber } from '@/ui/format'
import { Icon } from '@/ui/Icon'
import { SoundButton } from '@/ui/SoundButton'
import { EcosystemPanel } from '@/ui/EcosystemPanel'
import { EditorStatus } from '@/ui/EditorStatus'
import { focusPanel } from '@/ui/focus'
import { CalibrationDialog } from '@/ui/calibration/CalibrationDialog'
import { HistoryDialog } from '@/ui/history/HistoryDialog'
import { Library } from '@/ui/library/Library'
import { ProjectionDialog } from '@/ui/projection/ProjectionDialog'
import { ProjectsDialog } from '@/ui/projects/ProjectsDialog'
import { SceneBoundary } from '@/ui/SceneBoundary'
import { TimeBar } from '@/ui/TimeBar'
import { TopBar } from '@/ui/TopBar'
import { Welcome } from '@/ui/Welcome'
import { useEditorKeys } from '@/ui/useEditorKeys'
import type { SceneHandle } from '@/graphics/DioramaCanvas'

gsap.registerPlugin(useGSAP)

// Three.js es con diferencia lo más pesado: la interfaz se pinta mientras llega.
const DioramaCanvas = lazy(async () => {
  const [scene, ground] = await Promise.all([import('@/graphics/DioramaCanvas'), import('@/graphics/terrain/groundTextures')])
  await ground.prepareGroundTextures()
  return scene
})

const EXIT = { top: { y: -24 }, left: { x: -24 }, right: { x: 24 }, bottom: { y: 24 } }

export function App() {
  const chrome = useRef<HTMLDivElement>(null)
  const scene = useRef<SceneHandle>(null)
  const observeButton = useRef<HTMLButtonElement>(null)
  const wasObserving = useRef(false)
  const theme = useStudio((s) => s.theme)
  const observing = useStudio((s) => s.observing)
  const inStudio = useProjects((s) => s.screen === 'studio')
  const [projectsOpen, setProjectsOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [projectionOpen, setProjectionOpen] = useState(false)
  const [calibrationOpen, setCalibrationOpen] = useState(false)
  const setObserving = useStudio((s) => s.setObserving)
  // Un enlace puede llevar a la bienvenida con un diálogo abierto: no debe reaparecer sobre otro terrario.
  useEffect(() => useProjects.subscribe((s, before) => {
    if (s.screen === before.screen) return
    setHistoryOpen(false)
    setProjectionOpen(false)
    setCalibrationOpen(false)
  }), [])
  const [shot, setShot] = useState('')

  const [ready, setReady] = useState(false)
  const [broken, setBroken] = useState(false)
  const onReady = useCallback(() => setReady(true), [])

  const photograph = async () => {
    const photo = await scene.current?.photograph()
    const { projectName, snapshot } = useStudio.getState()
    if (photo) download(fileName(`${projectName}, día ${dayNumber(snapshot.minutes)}`, '.png'), photo)
    if (observing) setShot(photo ? 'Fotografía descargada.' : 'No se ha podido hacer la fotografía.')
    // En el estudio, el propio navegador enseña la descarga.
    else if (!photo) useEditor.getState().notify('No se ha podido hacer la fotografía.')
  }
  useEffect(() => {
    if (!shot) return
    const timer = setTimeout(() => setShot(''), 4000)
    return () => clearTimeout(timer)
  }, [shot])

  useEditorKeys()

  // La simulación arranca con la escena a la vista: ni la carga ni la bienvenida cuentan como tiempo del ecosistema.
  // Sin 3D sigue habiendo datos, diagnósticos y gráficas.
  useEffect(() => ((ready || broken) && inStudio ? startSimulation() : undefined), [ready, broken, inStudio])
  useEffect(() => {
    // Los botones de la bienvenida ya no existen: el foco pasa al primer panel.
    if (inStudio && document.activeElement === document.body) focusPanel('left')
  }, [inStudio])
  useEffect(() => (inStudio ? startAutosave() : undefined), [inStudio])
  useEffect(() => (inStudio ? startSound() : undefined), [inStudio])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  useEffect(() => {
    if (!observing) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setObserving(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [observing, setObserving])

  useGSAP(
    () => {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      for (const [side, offset] of Object.entries(EXIT)) {
        gsap.to(`[data-chrome="${side}"]`, {
          ...(observing ? offset : { x: 0, y: 0 }), autoAlpha: observing ? 0 : 1,
          duration: reduced ? 0 : 0.5, ease: 'power3.out', overwrite: true,
        })
      }
      if (wasObserving.current && !observing) {
        // GSAP devuelve la visibilidad en su primer fotograma, y lo oculto no admite foco.
        gsap.set('[data-chrome]', { visibility: 'inherit' })
        observeButton.current?.focus()
      }
      wasObserving.current = observing
    },
    { dependencies: [observing], scope: chrome },
  )

  return (
    <main className="relative h-full">
      <SceneBoundary onError={() => setBroken(true)}>
        <Suspense>
          <DioramaCanvas ref={scene} onReady={onReady} />
        </Suspense>
        <p role="status" className={`pointer-events-none absolute inset-0 grid place-items-center bg-paper font-serif text-xl text-muted italic transition-opacity duration-700 ${ready ? 'opacity-0' : ''}`}>
          {ready ? '' : 'Preparando el terrario…'}
        </p>
      </SceneBoundary>
      {!inStudio && <Welcome onOpenProjects={() => setProjectsOpen(true)} />}
      {projectsOpen && <ProjectsDialog onClose={() => setProjectsOpen(false)} />}
      {historyOpen && inStudio && <HistoryDialog onClose={() => setHistoryOpen(false)} />}
      {projectionOpen && inStudio && <ProjectionDialog onClose={() => setProjectionOpen(false)} />}
      {calibrationOpen && inStudio && <CalibrationDialog onClose={() => setCalibrationOpen(false)} />}
      <div ref={chrome} inert={observing} hidden={!inStudio} className="max-studio:pointer-events-none max-studio:absolute max-studio:inset-0 max-studio:z-10 max-studio:flex max-studio:flex-col max-studio:gap-2 max-studio:p-2">
        <TopBar onPhotograph={() => void photograph()} observeButton={observeButton} onOpenProjects={() => setProjectsOpen(true)} onResetCamera={() => scene.current?.resetCamera()} />
        <EditorStatus />
        <div data-chrome="bottom" className="studio:contents mt-auto grid min-h-0 grid-cols-2 grid-rows-[minmax(0,1fr)_auto] gap-2">
          <Library />
          <EcosystemPanel onOpenProjection={() => setProjectionOpen(true)} onOpenCalibration={() => setCalibrationOpen(true)} />
        </div>
        <TimeBar onOpenHistory={() => setHistoryOpen(true)} />
      </div>
      {observing && (
        <div className="absolute top-4 right-5 z-10 flex items-center gap-1 rounded-lg bg-panel p-1 text-ink">
          <p role="status" className={shot ? 'px-3' : 'sr-only'}>{shot}</p>
          <button type="button" className="grid size-10 place-items-center rounded-md hover:bg-line" onClick={() => void photograph()} aria-label="Fotografiar" title="Fotografiar"><Icon name="camera" /></button>
          <SoundButton className="grid size-10 place-items-center rounded-md hover:bg-line" />
          <button type="button" autoFocus onClick={() => setObserving(false)} className="h-10 rounded-md px-3 font-medium hover:bg-line">Salir (Esc)</button>
        </div>
      )}
    </main>
  )
}
