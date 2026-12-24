import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo } from 'react'
import { BackSide, FrontSide, type IUniform } from 'three'
import type { ContainerKind } from '@/domain/types'
import { clamp01 } from '@/core/math'
import { RENDER_ORDER, type GetEco } from '../contracts'
import { stage } from '../shared/studio'
import { createCorkMaterial, createMistMaterial, createShellMaterial, createSolidMaterial, createWoodMaterial } from './materials'
import { buildVessel, FLOOR_Y, vesselFootprint } from './profiles'

export { FLOOR_Y } from './profiles'

export interface GlassContainerProps {
  kind: ContainerKind
  getEco: GetEco
}

const noRaycast = () => undefined

function publishStage(kind: ContainerKind): void {
  const [x, z, round] = vesselFootprint(kind)
  stage.uFloorY.value = FLOOR_Y[kind]
  stage.uFootprint.value.set(x, z, round, 0)
}

/** El vaho persigue al valor simulado: con la simulación acelerada no parpadea. */
function easeMist(mist: IUniform<number>, goal: number, dt: number): void {
  const next = mist.value + (goal - mist.value) * (1 - Math.exp(-dt / 0.6))
  mist.value = goal <= 0 && next < 0.002 ? 0 : next
}

/**
 * Recipiente de vidrio. La pared se dibuja dos veces (fondo antes del contenido, frente después) con
 * mezcla premultiplicada y sin escribir profundidad, de modo que nunca oculta el interior.
 */
export function GlassContainer({ kind, getEco }: GlassContainerProps) {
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
    for (const g of [vessel.shell, vessel.solid, vessel.mist, vessel.wood, vessel.cork]) g?.dispose()
  }, [vessel])
  useEffect(() => () => {
    for (const m of Object.values(materials)) m.dispose()
  }, [materials])

  useFrame((_, delta) => easeMist(mist, clamp01(getEco().condensation), Math.min(delta, 0.1)))

  return (
    <group name="vessel">
      <mesh geometry={vessel.shell} material={materials.shellBack} renderOrder={RENDER_ORDER.glassBack} raycast={noRaycast} />
      <mesh geometry={vessel.mist} material={materials.mistBack} renderOrder={RENDER_ORDER.glassBack + 1} raycast={noRaycast} />
      <mesh geometry={vessel.mist} material={materials.mistFront} renderOrder={RENDER_ORDER.condensation} raycast={noRaycast} />
      <mesh geometry={vessel.shell} material={materials.shellFront} renderOrder={RENDER_ORDER.glassFront} raycast={noRaycast} />
      <mesh geometry={vessel.solid} material={materials.solid} renderOrder={RENDER_ORDER.glassFront + 1} raycast={noRaycast} />
      {vessel.wood && <mesh geometry={vessel.wood} material={materials.wood} castShadow receiveShadow raycast={noRaycast} />}
      {vessel.cork && <mesh geometry={vessel.cork} material={materials.cork} castShadow receiveShadow raycast={noRaycast} />}
    </group>
  )
}
