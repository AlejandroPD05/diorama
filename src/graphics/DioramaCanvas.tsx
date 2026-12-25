import { OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ComponentRef, type Ref } from 'react'
import { MathUtils, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, Spherical, Vector3, type Material, type WebGLRenderer } from 'three'
import { clamp } from '@/core/math'
import { CONTAINERS } from '@/domain/containers'
import { useEditor } from '@/state/editor'
import { isDialogOpen, isTextOrRange } from '@/state/keys'
import { hasSheet, useLayout } from '@/state/layout'
import { useProjects } from '@/state/projects'
import { qualityOf, useQuality } from '@/state/quality'
import { getEco, getSceneLight, useStudio } from '@/state/studio'
import { DioramaScene } from './DioramaScene'
import { FOV, frame } from './framing'
import { setFloraSway } from './elements'
import { FullPace } from './pace/FullPace'
import { LightPace } from './pace/LightPace'
import { pace } from './pace/signal'
import { detail } from './shared/detail'
import { Snapshots } from './Snapshots'

export interface SceneHandle {
  resetCamera(): void
  /** Fotografía de lo que se está viendo, sin guías ni interfaz. Null si el navegador no puede hacerla. */
  photograph(): Promise<Blob | null>
}

/** Lado largo de las fotografías (px). */
const PHOTO_SIDE = 3840

const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)')
/** Ancho reservado a cada lado para los paneles (px). */
const SIDE_PANEL = 330
/** En apaisado bajo, lo que tapan la barra de arriba y las dos de abajo (px). */
const LOW = { height: 560, top: 56, bottom: 120 }
/** Lo que sube la imagen con una hoja abierta, en fracción del alto. */
const SHEET_RISE = 0.2
const DISTANCE = [2.2, 16] as const
const POLAR = [0.12, Math.PI / 2 - 0.02] as const
/** Giro, elevación y escala de la distancia por pulsación. */
const ORBIT_KEYS: Record<string, readonly [number, number, number]> = {
  ArrowLeft: [-0.12, 0, 1], ArrowRight: [0.12, 0, 1], ArrowUp: [0, -0.08, 1], ArrowDown: [0, 0.08, 1], '+': [0, 0, 0.9], '-': [0, 0, 1.11],
}
/** Dirección de la vista inicial: ligeramente elevada y girada, como quien mira sobre una mesa. */
const VIEW = new Vector3(0.32, 0.3, 1).normalize()

function CameraRig({ handle, still }: { handle: Ref<SceneHandle>; still: boolean }) {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  // Solo reencuadra al pasar de apaisado a vertical, no con cada píxel de la ventana.
  const portrait = size.width < size.height
  const room = useRef({ aspect: 1, margin: 1.22, lift: 0.13 })
  const container = useStudio((s) => s.design.container)
  const compact = useLayout((s) => s.compact)
  const observing = useStudio((s) => s.observing)
  const welcoming = useProjects((s) => s.screen === 'welcome')

  useEffect(() => {
    // Proporción libre entre los paneles laterales, que en pantallas estrechas no están abiertos.
    const { width, height } = size
    const low = height < LOW.height && !welcoming
    room.current = {
      aspect: (compact ? width : width - 2 * SIDE_PANEL) / height,
      // El margen deja libre la barra de tiempo.
      margin: low ? height / (height - LOW.top - LOW.bottom) : 1.22,
      lift: low ? (LOW.bottom - LOW.top) / height : 0.13,
    }
  }, [size, compact, welcoming])

  const reset = useCallback(() => {
    const { target, distance } = frame(container, room.current)
    camera.position.copy(VIEW).multiplyScalar(distance).add(target)
    if (camera instanceof PerspectiveCamera) camera.updateProjectionMatrix()
    controls.current?.target.copy(target)
    controls.current?.update()
  }, [camera, container])
  const get = useThree((s) => s.get)
  useImperativeHandle(handle, () => ({
    resetCamera: reset,
    photograph: () => new Promise((resolve) => {
      const { gl, scene, size: view } = get()
      const ratio = gl.getPixelRatio()
      const scale = Math.min(PHOTO_SIDE, gl.capabilities.maxTextureSize) / Math.max(view.width, view.height)
      const overlay = scene.getObjectByName('editor-overlay')
      const shown = overlay?.visible ?? false
      const shift = camera instanceof PerspectiveCamera && camera.view?.enabled ? { ...camera.view } : null
      if (overlay) overlay.visible = false
      if (shift && camera instanceof PerspectiveCamera) camera.clearViewOffset()
      // El lienzo en pantalla no cambia de tamaño: solo su resolución, y vuelve a la suya antes de que el navegador pinte.
      gl.setPixelRatio(1)
      gl.setSize(Math.round(view.width * scale), Math.round(view.height * scale), false)
      gl.render(scene, camera)
      gl.domElement.toBlob(resolve, 'image/png')
      gl.setPixelRatio(ratio)
      gl.setSize(view.width, view.height, false)
      if (overlay) overlay.visible = shown
      if (shift && camera instanceof PerspectiveCamera) camera.setViewOffset(shift.fullWidth, shift.fullHeight, shift.offsetX, shift.offsetY, shift.width, shift.height)
      gl.render(scene, camera)
      pace.repaint = true
    }),
  }), [reset, get, camera])
  // Al entrar o salir de la bienvenida la cámara vuelve a su sitio.
  useEffect(reset, [reset, portrait, welcoming])

  // Corre la imagen, sin cambiar la perspectiva, hacia el lado que dejan libre el texto de la bienvenida o la hoja inferior.
  const sheet = useLayout(hasSheet) && !welcoming && !observing
  const rise = useRef({ value: 0, applied: '' })
  useFrame((_, dt) => {
    if (!(camera instanceof PerspectiveCamera)) return
    const r = rise.current
    const goal = sheet ? SHEET_RISE : 0
    r.value = REDUCED_MOTION.matches || Math.abs(goal - r.value) < 1e-3 ? goal : MathUtils.damp(r.value, goal, 9, dt)
    const { width, height } = size
    const x = welcoming && !compact ? -width * 0.19 : 0
    const key = [width, height, x, r.value].join()
    if (key === r.applied) return
    r.applied = key
    if (x || r.value) camera.setViewOffset(width, height, x, r.value * height, width, height)
    else camera.clearViewOffset()
  })

  // Las flechas giran la vista cuando no están moviendo un elemento; más y menos la acercan.
  useEffect(() => {
    if (welcoming) return
    const onKey = (e: KeyboardEvent) => {
      const turn = ORBIT_KEYS[e.key]
      const { selectedId, draft, aim } = useEditor.getState()
      if (!turn || e.ctrlKey || e.altKey || e.metaKey || isTextOrRange(e.target) || isDialogOpen()) return
      if (e.key.startsWith('Arrow') && (selectedId || draft || aim) && !observing) return
      const target = controls.current?.target
      if (!target) return
      e.preventDefault()
      const view = new Spherical().setFromVector3(camera.position.clone().sub(target))
      view.theta += turn[0]
      view.phi = clamp(view.phi + turn[1], POLAR[0], POLAR[1])
      view.radius = clamp(view.radius * turn[2], DISTANCE[0], DISTANCE[1])
      camera.position.setFromSpherical(view).add(target)
      controls.current?.update()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [camera, welcoming, observing])

  // Al desplazar, el punto de mira no puede alejarse del recipiente.
  const keepTargetNear = () => {
    const target = controls.current?.target
    if (!target) return
    target.set(clamp(target.x, -1.5, 1.5), clamp(target.y, 0, CONTAINERS[container].height), clamp(target.z, -1.5, 1.5))
  }

  return (
    <OrbitControls ref={controls} makeDefault enableDamping={!still} dampingFactor={0.07} minDistance={DISTANCE[0]} maxDistance={DISTANCE[1]}
      minPolarAngle={POLAR[0]} maxPolarAngle={POLAR[1]} onChange={keepTargetNear} autoRotate={(observing || welcoming) && !still && !REDUCED_MOTION.matches} autoRotateSpeed={0.25} />
  )
}

/** Fotogramas en los que los sistemas montan mallas, luces y entorno antes de compilar. */
const SETTLE_FRAMES = 3
/** Pasado este plazo se dibuja igualmente; Three espera entonces a lo que falte. */
const WARMUP_LIMIT_MS = 15_000

const isCompiled = (gl: WebGLRenderer, m: Material) =>
  (gl.properties.get(m) as { currentProgram?: { isReady(): boolean } }).currentProgram?.isReady() !== false

/**
 * Compila los ~30 shaders en paralelo antes del primer dibujo. Dibujar directamente obliga a esperar a cada
 * uno por turno: unos 9 s de página congelada en frío. Un useFrame con prioridad positiva desactiva el
 * dibujo automático de R3F, así que mientras esto esté montado la escena se actualiza pero no se pinta.
 */
function Warmup({ onDone }: { onDone: () => void }) {
  const frames = useRef(0)
  const pending = useRef<Set<Material> | null>(null)
  const deadline = useRef(0)
  useFrame(({ gl, scene, camera }) => {
    if (++frames.current < SETTLE_FRAMES) return
    if (!pending.current) {
      pending.current = new Set(gl.compile(scene, camera))
      deadline.current = performance.now() + WARMUP_LIMIT_MS
    }
    // No se usa compileAsync: si un material se libera mientras espera, su promesa no se resuelve nunca.
    for (const m of pending.current) if (isCompiled(gl, m)) pending.current.delete(m)
    if (pending.current.size === 0 || performance.now() > deadline.current) onDone()
  }, 1)
  return null
}

/** Avisa cuando ya hay imagen en pantalla. */
function FirstFrames({ onReady }: { onReady: () => void }) {
  const frames = useRef(0)
  useFrame(() => {
    if (++frames.current === 2) onReady()
  })
  return null
}

interface CanvasProps {
  ref?: Ref<SceneHandle>
  /** `false` mientras se prepara otra escena, al cambiar de calidad. */
  onReady: (ready: boolean) => void
}

/** El suavizado de bordes y el detalle se fijan al crear el lienzo: cambiar de calidad monta otro. */
export default function DioramaCanvas({ ref, onReady }: CanvasProps) {
  const light = useQuality(qualityOf) === 'light'
  return <QualityCanvas key={String(light)} ref={ref} light={light} onReady={onReady} />
}

function QualityCanvas({ ref, light, onReady }: CanvasProps & { light: boolean }) {
  const design = useStudio((s) => s.design)
  const theme = useStudio((s) => s.theme)
  const [warm, setWarm] = useState(false)
  const [ratio] = useState(() => Math.min(window.devicePixelRatio, 1.75))
  // En el estado y no en el lienzo: al volver a pintarse, React Three Fiber repone la que reciba aquí.
  const [tuned, setTuned] = useState(ratio)
  // Antes que los efectos de la escena, que es donde se construyen las mallas.
  useLayoutEffect(() => {
    detail.light = light
    // La brisa obligaría a dibujar sin parar.
    setFloraSway(light ? 0 : 1)
    onReady(false)
  }, [light, onReady])
  const shown = useCallback(() => onReady(true), [onReady])
  return (
    <Canvas className="absolute! inset-0" dpr={tuned} shadows={{ type: PCFShadowMap }} camera={{ fov: FOV, near: 0.1, far: 80, position: [2.4, 3.4, 8] }}
      onPointerMissed={() => {
        const editor = useEditor.getState()
        if (editor.tool.kind === 'select') editor.select(null)
      }}
      onCreated={(three) => {
        three.gl.domElement.role = 'img'
        three.gl.domElement.ariaLabel = 'Terrario en 3D. Con las flechas gira y con más y menos se acerca o se aleja, si no hay nada seleccionado.'
        if (import.meta.env.DEV) Object.assign(window, { __three: three })
      }}
      gl={{ antialias: !light, powerPreference: 'high-performance', toneMapping: NeutralToneMapping }}>
      {warm ? (
        <>
          <Snapshots />
          <FirstFrames onReady={shown} />
          {light ? <LightPace /> : <FullPace ratio={ratio} onRatio={setTuned} />}
        </>
      ) : (
        <Warmup onDone={() => setWarm(true)} />
      )}
      <CameraRig handle={ref ?? null} still={light} />
      <DioramaScene design={design} getEco={getEco} getLight={getSceneLight} theme={theme} />
    </Canvas>
  )
}
