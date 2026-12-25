import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Vector3 } from 'three'
import { nextGesture, useEditor } from '@/state/editor'
import { isDialogOpen, isTextOrRange } from '@/state/keys'
import { useStudio } from '@/state/studio'
import { elementIdOf } from '../elements'
import { setCursor, setOrbitEnabled } from './orbit'

/** Desplazamiento en píxeles que distingue un clic de un arrastre. */
const CLICK_SLOP = 4
const SCULPT_INTERVAL = 1 / 15
/** Altura que mueve el pincel en cada aplicación (dm). */
const SCULPT_STEP = 0.022

/** Derecha y adelante, según la vista. */
const ARROWS: Record<string, readonly [number, number]> = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }

interface Drag {
  id: string
  startX: number
  startY: number
  moved: boolean
  /** Punto del terreno bajo el cursor al pulsar: evita que el elemento salte hasta él. Null si detrás no hay terreno. */
  grab: { x: number; z: number; elementX: number; elementZ: number } | null
}

/** Traduce el puntero sobre la escena en acciones del editor. */
export function useSceneEditing() {
  const get = useThree((s) => s.get)
  const tool = useEditor((s) => s.tool)
  const observing = useStudio((s) => s.observing)
  const drafting = useEditor((s) => s.draft !== null)
  const [brush, setBrush] = useState<{ x: number; z: number } | null>(null)
  const drag = useRef<Drag | null>(null)
  const stroke = useRef<{ x: number; z: number; gesture: number; wait: number } | null>(null)

  const placing = tool.kind === 'place'
  const sculpting = tool.kind === 'sculpt'
  const watering = tool.kind === 'water'

  useEffect(() => {
    setCursor(get, placing || sculpting || watering ? 'crosshair' : drafting ? 'grabbing' : '')
    return () => {
      setCursor(get, '')
    }
  }, [get, placing, sculpting, watering, drafting])

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const d = drag.current
      if (!d || d.moved || Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < CLICK_SLOP) return
      d.moved = true
      useEditor.getState().beginDraft(d.id)
    }
    const end = () => {
      if (!drag.current && !stroke.current) return
      if (drag.current?.moved) useEditor.getState().commitDraft()
      drag.current = null
      stroke.current = null
      setOrbitEnabled(get, true)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
    }
  }, [get])

  // Flechas: mueven lo que se coloca o lo seleccionado en el sentido en que se ve en pantalla.
  useEffect(() => {
    if (observing) return
    const onKey = (e: KeyboardEvent) => {
      const direction = ARROWS[e.key]
      if (!direction || e.ctrlKey || e.altKey || e.metaKey || isTextOrRange(e.target) || isDialogOpen()) return
      const editor = useEditor.getState()
      const element = editor.aim ?? editor.draft?.element ?? useStudio.getState().design.elements.find((x) => x.id === editor.selectedId)
      if (!element) return
      e.preventDefault()
      const forward = get().camera.getWorldDirection(new Vector3()).setY(0).normalize()
      const step = e.shiftKey ? 0.2 : 0.05
      const x = element.x + (forward.x * direction[1] - forward.z * direction[0]) * step
      const z = element.z + (forward.z * direction[1] + forward.x * direction[0]) * step
      if (editor.aim) editor.aimAt(x, z)
      else if (editor.draft) editor.hover(x, z)
      else editor.transform({ x, z })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [observing, get])

  useFrame((_, dt) => {
    const s = stroke.current
    if (!s) return
    s.wait -= dt
    if (s.wait > 0) return
    s.wait = SCULPT_INTERVAL
    useEditor.getState().sculpt(s.x, s.z, SCULPT_STEP, s.gesture)
  })

  const terrain = useMemo(() => {
    if (observing) return {}
    const isClick = (e: ThreeEvent<MouseEvent>) => e.delta <= CLICK_SLOP
    // El terreno es opaco: lo que queda detrás no debe reaccionar.
    return {
      onPointerMove: (e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation()
        const { x, z } = e.point
        if (sculpting) {
          setBrush({ x, z })
          if (stroke.current) Object.assign(stroke.current, { x, z })
          return
        }
        const editor = useEditor.getState()
        if (watering) return void editor.aimAt(x, z)
        if (placing) return editor.hover(x, z)
        const d = drag.current
        if (!d?.moved || !editor.draft) return
        d.grab ??= { x, z, elementX: editor.draft.element.x, elementZ: editor.draft.element.z }
        editor.hover(d.grab.elementX + x - d.grab.x, d.grab.elementZ + z - d.grab.z)
      },
      onPointerOut: () => setBrush(null),
      onPointerDown: (e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation()
        if (!sculpting || e.button !== 0) return
        setOrbitEnabled(get, false)
        stroke.current = { x: e.point.x, z: e.point.z, gesture: nextGesture(), wait: 0 }
      },
      onClick: (e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation()
        if (!isClick(e)) return
        const editor = useEditor.getState()
        if (placing) {
          // En pantallas táctiles el toque llega sin movimiento previo.
          editor.hover(e.point.x, e.point.z)
          editor.commitDraft()
        } else if (watering) {
          if (editor.aimAt(e.point.x, e.point.z)) editor.water()
        } else if (!sculpting) editor.select(null)
      },
    }
  }, [observing, placing, sculpting, watering, get])

  // Mientras se coloca, se modela, se riega o se arrastra, el puntero atraviesa los elementos y llega al terreno.
  const elements = useMemo(() => {
    if (observing || placing || sculpting || watering || drafting) return undefined
    return {
      onClick: (e: ThreeEvent<MouseEvent>) => {
        if (e.delta > CLICK_SLOP) return
        e.stopPropagation()
        useEditor.getState().select(elementIdOf(e.object))
      },
      onPointerDown: (e: ThreeEvent<PointerEvent>) => {
        const id = elementIdOf(e.object)
        if (e.button !== 0) return
        e.stopPropagation()
        // Solo se arrastra lo ya seleccionado: así orbitar sobre las plantas nunca las mueve por error.
        if (!id || id !== useEditor.getState().selectedId) return
        setOrbitEnabled(get, false)
        const element = useStudio.getState().design.elements.find((x) => x.id === id)
        // Se mira al pulsar: con el equipo cargado, el primer movimiento que llega puede ser ya muy largo.
        const ground = e.intersections.find((hit) => hit.object.name === 'terrain-top')?.point
        const grab = element && ground ? { x: ground.x, z: ground.z, elementX: element.x, elementZ: element.z } : null
        drag.current = { id, startX: e.nativeEvent.clientX, startY: e.nativeEvent.clientY, moved: false, grab }
      },
      onPointerMove: (e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation()
        setCursor(get, elementIdOf(e.object) === useEditor.getState().selectedId ? 'grab' : 'pointer')
      },
      onPointerOut: () => {
        setCursor(get, '')
      },
    }
  }, [observing, placing, sculpting, watering, drafting, get])

  return { terrain, elements, brush: sculpting ? brush : null }
}
