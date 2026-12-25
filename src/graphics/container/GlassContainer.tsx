import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { BackSide, FrontSide, type BufferGeometry, type Group, type IUniform, type Material } from 'three'
import type { ContainerKind } from '@/domain/types'
import { clamp01 } from '@/core/math'
import { RENDER_ORDER, type GetEco } from '../contracts'
import { detail } from '../shared/detail'
import { stage } from '../shared/studio'
import { createCorkMaterial, createMistMaterial, createShellMaterial, createSolidMaterial, createWoodMaterial } from './materials'
import { buildVessel, DOME_RIM, FLOOR_Y, lidPose, vesselFootprint, type VesselPart } from './profiles'

export { FLOOR_Y } from './profiles'

export interface GlassContainerProps {
  kind: ContainerKind
  /** Apertura de la tapa, 0–1. */
  opening: number
  getEco: GetEco
}

/** El corcho nace del surco de la peana. */
const WEDGE_FOOT = 0.045

/** Tres apoyos: ninguno justo delante, donde taparía el corte del sustrato. */
const WEDGE_ANGLES = [0.95, 0.95 + (2 * Math.PI) / 3, 0.95 + (4 * Math.PI) / 3] as const

const noRaycast = () => undefined

function publishStage(kind: ContainerKind): void {
  const [x, z, round] = vesselFootprint(kind)
  stage.uFloorY.value = FLOOR_Y[kind]
  stage.uFootprint.value.set(x, z, round, 0)
}

function poseLid(kind: ContainerKind, opening: number, lid: Group | null, wedges: Group | null): void {
  const { position, tilt, gap } = lidPose(kind, opening)
  lid?.position.set(...position)
  lid?.rotation.set(0, 0, tilt)
  if (!wedges) return
  wedges.visible = gap > 0.02
  wedges.scale.set(1, gap + WEDGE_FOOT, 1)
}

/** El vaho persigue al valor simulado: con la simulación acelerada no parpadea. */
function easeMist(mist: IUniform<number>, goal: number, dt: number): void {
  const next = mist.value + (goal - mist.value) * (1 - Math.exp(-dt / 0.6))
  mist.value = goal <= 0 && next < 0.002 ? 0 : next
}

type Materials = Record<'shellBack' | 'shellFront' | 'solid' | 'mistBack' | 'mistFront' | 'wood' | 'cork', Material>

function Part({ part, materials }: { part: VesselPart; materials: Materials }) {
  return (
    <>
      {part.shell && !detail.light && <mesh geometry={part.shell} material={materials.shellBack} renderOrder={RENDER_ORDER.glassBack} raycast={noRaycast} />}
      {part.mist && !detail.light && <mesh geometry={part.mist} material={materials.mistBack} renderOrder={RENDER_ORDER.glassBack + 1} raycast={noRaycast} />}
      {part.mist && <mesh geometry={part.mist} material={materials.mistFront} renderOrder={RENDER_ORDER.condensation} raycast={noRaycast} />}
      {part.shell && <mesh geometry={part.shell} material={materials.shellFront} renderOrder={RENDER_ORDER.glassFront} raycast={noRaycast} />}
      {part.solid && <mesh geometry={part.solid} material={materials.solid} renderOrder={RENDER_ORDER.glassFront + 1} raycast={noRaycast} />}
      {part.wood && <mesh geometry={part.wood} material={materials.wood} castShadow receiveShadow raycast={noRaycast} />}
      {part.cork && <mesh geometry={part.cork} material={materials.cork} castShadow receiveShadow raycast={noRaycast} />}
    </>
  )
}

/**
 * Recipiente de vidrio. La pared se dibuja dos veces (fondo antes del contenido, frente después) con
 * mezcla premultiplicada y sin escribir profundidad, de modo que nunca oculta el interior.
 */
export function GlassContainer({ kind, opening, getEco }: GlassContainerProps) {
  const vessel = useMemo(() => buildVessel(kind), [kind])
  const mist = useMemo<IUniform<number>>(() => ({ value: 0 }), [])
  const materials = useMemo(() => {
    // Número entero de carriles de reguero en los recipientes de revolución, para que cierre el contorno.
    const girth = kind === 'box' ? 1 : (Math.round((Math.PI * 2 * 1.4) / 0.17) * 0.17) / (Math.PI * 2)
    return {
      shellBack: createShellMaterial(BackSide),
      shellFront: createShellMaterial(FrontSide),
      solid: createSolidMaterial(),
      mistBack: createMistMaterial(BackSide, mist, vessel.top, girth),
      mistFront: createMistMaterial(FrontSide, mist, vessel.top, girth),
      wood: createWoodMaterial(),
      cork: createCorkMaterial(),
    }
  }, [kind, vessel, mist])

  useLayoutEffect(() => publishStage(kind), [kind])
  useEffect(() => () => {
    for (const g of [...Object.values(vessel.body), ...Object.values(vessel.lid), vessel.wedge] as (BufferGeometry | null)[]) g?.dispose()
  }, [vessel])
  useEffect(() => () => {
    for (const m of Object.values(materials)) m.dispose()
  }, [materials])

  const lid = useRef<Group>(null)
  const wedges = useRef<Group>(null)
  /** Apertura que se está viendo; negativa hasta el primer fotograma, que no se anima. */
  const shown = useRef(-1)

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1)
    easeMist(mist, clamp01(getEco().condensation), dt)
    if (shown.current === opening) return
    const next = shown.current < 0 ? opening : shown.current + (opening - shown.current) * (1 - Math.exp(-dt / 0.22))
    shown.current = Math.abs(next - opening) < 0.0005 ? opening : next
    poseLid(kind, shown.current, lid.current, wedges.current)
  })
  useLayoutEffect(() => poseLid(kind, Math.max(0, shown.current), lid.current, wedges.current), [kind])

  return (
    <group name="vessel">
      <Part part={vessel.body} materials={materials} />
      <group ref={lid} name="lid">
        <Part part={vessel.lid} materials={materials} />
      </group>
      <group ref={wedges} position={[0, -WEDGE_FOOT, 0]}>
        {vessel.wedge && WEDGE_ANGLES.map((a) => (
          <mesh key={a} geometry={vessel.wedge!} material={materials.cork} position={[DOME_RIM * Math.sin(a), 0, DOME_RIM * Math.cos(a)]} castShadow receiveShadow raycast={noRaycast} />
        ))}
      </group>
    </group>
  )
}
