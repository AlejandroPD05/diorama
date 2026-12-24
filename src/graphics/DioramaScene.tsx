import { Fragment } from 'react'
import { elementBounds } from '@/domain/extent'
import type { WaterElement } from '@/domain/types'
import { useEditor, WATERING_RADIUS } from '@/state/editor'
import type { Theme } from '@/state/preferences'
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
      <WaterDrops design={design} />
      <EditorOverlay design={design} getEco={getEco} brush={editing.brush} />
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

function EditorOverlay({ design, getEco, brush }: SceneProps & { brush: { x: number; z: number } | null }) {
  const draft = useEditor((s) => s.draft)
  const tool = useEditor((s) => s.tool)
  const aim = useEditor((s) => s.aim)
  const selectedId = useEditor((s) => s.selectedId)
  const observing = useStudio((s) => s.observing)
  if (observing) return null
  const selected = draft ? undefined : design.elements.find((e) => e.id === selectedId)
  return (
    <group name="editor-overlay">
      {draft && (
        <>
          <ElementGhost element={draft.element} design={design} valid={!draft.problem} getEco={getEco} />
          <GroundRing design={design} x={draft.element.x} z={draft.element.z} color={draft.problem ? RING_COLOR.invalid : RING_COLOR.valid}
            radius={Math.max(0.12, elementBounds(draft.element, getEco().plants[draft.element.id]).radius)} />
        </>
      )}
      {selected && <SelectionMarker design={design} element={selected} />}
      {aim && <GroundRing design={design} x={aim.x} z={aim.z} radius={WATERING_RADIUS} color={RING_COLOR.water} />}
      {brush && tool.kind === 'sculpt' && <GroundRing design={design} x={brush.x} z={brush.z} radius={tool.radius} color={RING_COLOR.brush} />}
    </group>
  )
}
