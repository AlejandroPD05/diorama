import { Html } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react'
import { Plane, Raycaster, Vector2, Vector3 } from 'three'
import { clamp } from '@/core/math'
import { elementBounds } from '@/domain/extent'
import { surfaceHeight } from '@/domain/terrain'
import type { DioramaDesign, DioramaElement } from '@/domain/types'
import { nextGesture, SCALE_RANGE, useEditor } from '@/state/editor'
import { useStudio } from '@/state/studio'
import { GroundRing, RING_COLOR } from './GroundRing'
import { setOrbitEnabled } from './orbit'

const MIN_RING = 0.17
const HANDLE_GAP = 0.06

const plane = new Plane()
const up = new Vector3(0, 1, 0)
const hit = new Vector3()
const ndc = new Vector2()
const raycaster = new Raycaster()

interface HandleProps {
  position: [number, number, number]
  label: string
  onStart?: (point: Vector3) => void
  onDrag: (point: Vector3, gesture: number) => void
  children: ReactNode
}

function Handle({ position, label, onStart, onDrag, children }: HandleProps) {
  const get = useThree((s) => s.get)
  const gesture = useRef(0)
  const height = useRef(0)
  /** Punto bajo el cursor, en el plano horizontal donde empezó el gesto. */
  const pointAt = (e: PointerEvent) => {
    const { camera, gl } = get()
    const r = gl.domElement.getBoundingClientRect()
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2)
    raycaster.setFromCamera(ndc, camera)
    plane.set(up, -height.current)
    return raycaster.ray.intersectPlane(plane, hit)
  }
  const move = (e: PointerEvent) => {
    const point = gesture.current ? pointAt(e) : null
    if (point) onDrag(point, gesture.current)
  }
  const end = () => {
    gesture.current = 0
    setOrbitEnabled(get, true)
  }
  // Si el tirador desaparece a medio gesto (Esc, Supr, deshacer), nadie más devolvería la cámara.
  useEffect(() => () => {
    if (gesture.current) setOrbitEnabled(get, true)
  }, [get])
  return (
    <Html position={position} center zIndexRange={[5, 0]}>
      {/* Ratón y táctil: con teclado se usan los campos del panel, por eso no entra en el orden de tabulación. */}
      <button type="button" tabIndex={-1} aria-label={label} title={label}
        className="grid size-8 cursor-grab touch-none place-items-center rounded-full bg-ink text-paper shadow-md active:cursor-grabbing"
        onPointerDown={(e) => {
          e.stopPropagation()
          e.currentTarget.setPointerCapture(e.pointerId)
          gesture.current = nextGesture()
          height.current = position[1]
          const point = pointAt(e)
          if (point) onStart?.(point)
          setOrbitEnabled(get, false)
        }}
        onClick={(e) => e.stopPropagation()} onPointerMove={move} onPointerUp={end} onLostPointerCapture={end}>
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4.5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">{children}</svg>
      </button>
    </Html>
  )
}

/** Anillo del elemento seleccionado con tiradores para girarlo y escalarlo sobre el propio terreno. */
export function SelectionMarker({ design, element }: { design: DioramaDesign; element: DioramaElement }) {
  const transform = useEditor((s) => s.transform)
  // La instantánea cambia a 4 Hz como mucho: basta para que el anillo acompañe el crecimiento.
  const growth = useStudio((s) => s.snapshot.plants.find((p) => p.id === element.id))
  const { radius } = elementBounds(element, growth)
  const ring = Math.max(MIN_RING, radius)
  const yaw = element.rotation[1]
  const at = (angle: number): [number, number, number] => {
    const x = element.x + Math.cos(angle) * (ring + HANDLE_GAP)
    const z = element.z - Math.sin(angle) * (ring + HANDLE_GAP)
    return [x, surfaceHeight(design, x, z) + 0.05, z]
  }
  const [min, max] = SCALE_RANGE[element.category]
  const distance = (p: Vector3) => Math.max(0.01, Math.hypot(p.x - element.x, p.z - element.z) - HANDLE_GAP)
  // La escala se mide desde el inicio del gesto: acumular pasos la dispararía cuando el anillo está en su mínimo.
  const grip = useRef({ scale: 1, distance: 1 })
  return (
    <>
      <GroundRing design={design} x={element.x} z={element.z} radius={ring} color={RING_COLOR.selected} />
      {element.category !== 'water' && (
        <Handle position={at(yaw)} label="Girar"
          onDrag={(p, gesture) => transform({ rotation: [element.rotation[0], Math.atan2(element.z - p.z, p.x - element.x), element.rotation[2]] }, gesture)}>
          <path d="M20 12a8 8 0 1 1-2.5-5.8M20 4v4.5h-4.5" />
        </Handle>
      )}
      <Handle position={at(yaw + Math.PI)} label="Cambiar tamaño"
        onStart={(p) => {
          grip.current = { scale: element.scale, distance: distance(p) }
        }}
        onDrag={(p, gesture) => transform({ scale: clamp((grip.current.scale * distance(p)) / grip.current.distance, min, max) }, gesture)}>
        <path d="M14 4h6v6M20 4l-6.5 6.5M10 20H4v-6M4 20l6.5-6.5" />
      </Handle>
    </>
  )
}
