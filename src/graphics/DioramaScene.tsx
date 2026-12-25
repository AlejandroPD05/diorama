import { Fragment } from 'react'
import { elementBounds } from '@/domain/extent'
import type { WaterElement } from '@/domain/types'
import { useEditor, WATERING_RADIUS } from '@/state/editor'
import type { Theme } from '@/state/preferences'
import { qualityOf, useQuality } from '@/state/quality'
import { useStudio } from '@/state/studio'
import { GlassContainer } from './container/GlassContainer'
import type { GetSceneLight, SceneProps } from './contracts'
import { GroundRing, RING_COLOR } from './editor/GroundRing'
import { SelectionMarker } from './editor/SelectionMarker'
import { useSceneEditing } from './editor/useSceneEditing'
import { ElementGhost, TerrariumElements } from './elements'
import { Backdrop } from './lighting/Backdrop'
import { SceneLighting } from './lighting/SceneLighting'
import { TerrainMesh } from './terrain/TerrainMesh'
import { pondShape } from './water/pond'
import { WaterDrops } from './water/WaterDrops'
import { PondWater } from './water/PondWater'

const isWater = (e: SceneProps['design']['elements'][number]): e is WaterElement => e.category === 'water'

export function DioramaScene({ design, getEco, getLight, theme }: SceneProps & { getLight: GetSceneLight; theme: Theme }) {
  const editing = useSceneEditing()
  return (
    <>
      <SceneLighting design={design} getLight={getLight} />
      <Backdrop theme={theme} getEco={getEco} />
      <TerrainMesh design={design} getEco={getEco} {...editing.terrain} />
      <TerrariumElements design={design} getEco={getEco} events={editing.elements} />
      {design.elements.filter(isWater).map((e) => (
        <Fragment key={e.id}>
          <PondWater element={e} design={design} getEco={getEco} />
          <PondPicker element={e} design={design} events={editing.elements} />
        </Fragment>
      ))}
      <GlassContainer kind={design.container} opening={design.environment.ventilation} getEco={getEco} />
      {/* No forma parte del terrario: no sale en las fotografías y, sin tarjeta gráfica, se dibuja en vivo sobre la imagen guardada. */}
      <group name="editor-overlay">
        <WaterDrops design={design} />
        <Guides design={design} getEco={getEco} brush={editing.brush} />
      </group>
    </>
  )
}

/** Disco invisible sobre la lámina: el agua no tiene una malla que convenga probar con un rayo. */
function PondPicker({ element, design, events }: { element: WaterElement; design: SceneProps['design']; events: ReturnType<typeof useSceneEditing>['elements'] }) {
  const shape = pondShape(design, element)
  return (
    <mesh {...events} visible={false} userData={{ elementId: element.id }} position={[shape.x, shape.full + 0.01, shape.z]} rotation-x={-Math.PI / 2}>
      <circleGeometry args={[shape.radius * 0.92, 24]} />
    </mesh>
  )
}

function Guides({ design, getEco, brush }: SceneProps & { brush: { x: number; z: number } | null }) {
  // El siguiente ejemplar nace dentro del que se acaba de colocar: no se dibuja hasta que se aparta.
  const draft = useEditor((s) => (s.planted ? null : s.draft))
  const landing = useEditor((s) => s.landing)
  const light = useQuality(qualityOf) === 'light'
  const tool = useEditor((s) => s.tool)
  const aim = useEditor((s) => s.aim)
  const selectedId = useEditor((s) => s.selectedId)
  const observing = useStudio((s) => s.observing)
  if (observing) return null
  // Lo soltado sigue en vilo hasta que sale en la imagen: si no, desaparecería un momento.
  const arriving = light && landing && landing.id !== draft?.element.id ? landing : null
  const ghosts = [...(arriving ? [{ element: arriving, valid: true }] : []), ...(draft ? [{ element: draft.element, valid: !draft.problem }] : [])]
  const selected = draft ? undefined : design.elements.find((e) => e.id === selectedId)
  return (
    <>
      {/* Con clave: al soltarlo es el mismo modelo, sin volver a construirlo. */}
      {ghosts.map(({ element, valid }) => <ElementGhost key={element.id} element={element} design={design} valid={valid} getEco={getEco} />)}
      {draft && (
        <GroundRing design={design} x={draft.element.x} z={draft.element.z} color={draft.problem ? RING_COLOR.invalid : RING_COLOR.valid}
          radius={Math.max(0.12, elementBounds(draft.element, getEco().plants[draft.element.id]).radius)} />
      )}
      {selected && <SelectionMarker design={design} element={selected} />}
      {aim && <GroundRing design={design} x={aim.x} z={aim.z} radius={WATERING_RADIUS} color={RING_COLOR.water} />}
      {brush && tool.kind === 'sculpt' && <GroundRing design={design} x={brush.x} z={brush.z} radius={tool.radius} color={RING_COLOR.brush} />}
    </>
  )
}
