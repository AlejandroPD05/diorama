import { useFrame, type ThreeElements } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import type { Camera, Group, Material, Scene, WebGLRenderer } from 'three'
import { isPlant, type DioramaDesign, type DioramaElement } from '@/domain/types'
import type { EcoState } from '@/ecology/types'
import type { GetEco, SceneProps } from '@/graphics/contracts'
import { setFloraTime } from './core/materials'
import { FaunaSystem } from './ground/FaunaSystem'
import { FungiSystem } from './ground/FungiSystem'
import { LitterSystem } from './ground/LitterSystem'
import { HardscapeSystem } from './hardscape/HardscapeSystem'
import { VegetationSystem } from './plants/VegetationSystem'
import { pace } from '../pace/signal'

type GroupEvents = Pick<ThreeElements['group'], 'onClick' | 'onPointerDown' | 'onPointerUp' | 'onPointerMove' | 'onPointerOver' | 'onPointerOut' | 'onDoubleClick' | 'onContextMenu'>

export interface ElementsProps extends SceneProps {
  /** Manejadores de puntero de R3F; `elementIdOf(event.object)` da el elemento. */
  events?: GroupEvents
}

interface System {
  setDesign: (design: DioramaDesign) => void
  setValid?: (valid: boolean) => void
  update?: (eco: EcoState | null, dt: number) => void
  dispose: () => void
  readonly group: Group
}

const isReady = (gl: WebGLRenderer, m: Material) => (gl.properties.get(m) as { currentProgram?: { isReady: () => boolean } }).currentProgram?.isReady() !== false

/** Compila lo visible en segundo plano; el grupo espera oculto para no congelar el arrastre. */
class Warmup {
  private pending: Set<Material> | null = null
  private done = false

  step(group: Group, gl: WebGLRenderer, camera: Camera, scene: Scene): void {
    if (this.done) return
    if (!this.pending) {
      this.pending = new Set()
      for (const child of group.children) if (child.visible) for (const m of gl.compile(child, camera, scene)) this.pending.add(m)
    }
    this.done = [...this.pending].every((m) => isReady(gl, m))
    group.visible = this.done
    if (this.done) pace.repaint = true
  }
}

/**
 * Ciclo de vida común de los sistemas imperativos: se crean al montar, reciben cada diseño nuevo y liberan
 * la GPU al desmontar. React solo aporta el grupo contenedor; nada pasa por su estado.
 */
function SystemView<T extends System>({ create, design, getEco, events, valid }: { create: () => T; design: DioramaDesign; getEco?: GetEco; events?: GroupEvents; valid?: boolean }) {
  const preview = valid !== undefined
  const root = useRef<Group>(null)
  const system = useRef<T | null>(null)
  const warmup = useRef<Warmup | null>(null)
  useEffect(() => {
    const s = create()
    system.current = s
    warmup.current = preview ? new Warmup() : null
    root.current?.add(s.group)
    return () => {
      s.group.removeFromParent()
      s.dispose()
      system.current = null
    }
  }, [create, preview])
  useEffect(() => {
    system.current?.setDesign(design)
  }, [create, design])
  useEffect(() => {
    system.current?.setValid?.(valid ?? true)
  }, [create, valid])
  useFrame(({ clock, gl, camera, scene }, dt) => {
    setFloraTime(clock.elapsedTime)
    const s = system.current
    if (!s) return
    s.update?.(getEco ? getEco() : null, dt)
    warmup.current?.step(s.group, gl, camera, scene)
  })
  return <group ref={root} {...events} />
}

const createVegetation = () => new VegetationSystem()
const createHardscape = () => new HardscapeSystem()
const createFungi = () => new FungiSystem()
const createFauna = () => new FaunaSystem()
const createLitter = () => new LitterSystem()

/** Todas las plantas y musgos del diseño. */
export function Vegetation({ design, getEco, events }: ElementsProps) {
  return <SystemView create={createVegetation} design={design} getEco={getEco} events={events} />
}

/** Rocas y maderas, con el musgo que las coloniza. */
export function Hardscape({ design, getEco, events }: ElementsProps) {
  return <SystemView create={createHardscape} design={design} getEco={getEco} events={events} />
}

/** Cuerpos fructíferos del motor ecológico. */
export function Fungi({ design, getEco }: SceneProps) {
  return <SystemView create={createFungi} design={design} getEco={getEco} />
}

/** Cochinillas y colémbolos, repartidos como dice el motor. */
export function Fauna({ design, getEco }: SceneProps) {
  return <SystemView create={createFauna} design={design} getEco={getEco} />
}

/** Hojas caídas según la materia orgánica de cada celda. */
export function LeafLitter({ design, getEco }: SceneProps) {
  return <SystemView create={createLitter} design={design} getEco={getEco} />
}

export interface ElementGhostProps {
  element: DioramaElement
  design: DioramaDesign
  valid: boolean
  /** Da a la previsualización el tamaño y la salud reales si la planta ya existe. */
  getEco?: GetEco
}

const ghostPlant = () => new VegetationSystem(true)
const ghostHard = () => new HardscapeSystem(true)

/**
 * Previsualización translúcida del elemento que se está colocando. No proyecta selección ni requiere que
 * el elemento exista en el diseño. El agua no tiene modelo aquí: la dibuja su propio módulo.
 */
export function ElementGhost({ element, design, valid, getEco }: ElementGhostProps) {
  const solo = useMemo<DioramaDesign>(() => ({ ...design, elements: [element] }), [design, element])
  if (element.category === 'water') return null
  return isPlant(element) ? <SystemView create={ghostPlant} design={solo} getEco={getEco} valid={valid} /> : <SystemView create={ghostHard} design={solo} getEco={getEco} valid={valid} />
}

/** Atajo con todo el contenido del terrario en el orden recomendado. */
export function TerrariumElements({ design, getEco, events }: ElementsProps) {
  return (
    <>
      <Hardscape design={design} getEco={getEco} events={events} />
      <Vegetation design={design} getEco={getEco} events={events} />
      <Fungi design={design} getEco={getEco} />
      <LeafLitter design={design} getEco={getEco} />
      <Fauna design={design} getEco={getEco} />
    </>
  )
}
