import { useFrame, type ThreeElements } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo } from 'react'
import { DoubleSide, type Intersection, Matrix4, type Mesh, Ray, type Raycaster, Vector3, type Vector4 } from 'three'
import { footprintHalfExtent, interiorRadiusAt, CONTAINERS, isInside } from '@/domain/containers'
import { surfaceHeight } from '@/domain/terrain'
import type { DioramaDesign, WaterElement } from '@/domain/types'
import { GRID_SIZE, type EcoState } from '@/ecology/types'
import type { SceneProps } from '../contracts'
import { pondCapacity, pondFill, pondLevel, pondShape, type PondShape } from '../water/pond'
import { buildDebris, disposeDebris, isBarren, type DebrisMaterials, type PondZone } from './debris'
import { ContactField } from './contactField'
import { EcoField } from './ecoField'
import { applyGround, createGroundMaterial, createGroundUniforms, MAX_PONDS, type GroundUniforms } from './groundMaterial'
import { groundTextures, retainGroundTextures } from './groundTextures'
import { buildTerrainGeometry, surfaceNormalAt, type GroundDesign } from './terrainGeometry'

export { surfaceNormalAt } from './terrainGeometry'

type PointerProps = Pick<
  ThreeElements['mesh'],
  'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerOver' | 'onPointerOut' | 'onPointerEnter' | 'onPointerLeave' | 'onPointerCancel' | 'onClick' | 'onDoubleClick' | 'onContextMenu' | 'onWheel'
>

/** Los eventos de puntero se aplican solo a la cara superior; `event.point` cae sobre surfaceHeight(). */
export interface TerrainMeshProps extends SceneProps, PointerProps {}

/** Huecos de la capa de drenaje que puede ocupar el agua libre. */
const GRAVEL_POROSITY = 0.35

interface PondLink { id: string; shape: PondShape; capacity: number }

const isWater = (e: DioramaDesign['elements'][number]): e is WaterElement => e.category === 'water'

function footprintArea(kind: DioramaDesign['container']): number {
  const f = CONTAINERS[kind].footprint
  return f.shape === 'rect' ? 4 * f.halfX * f.halfZ : Math.PI * interiorRadiusAt(kind, 0.1) ** 2
}

/** Lleva a los uniformes del suelo lo que cambia con la simulación. */
function syncGround(uniforms: GroundUniforms, field: EcoField, eco: EcoState, halfExtent: number, area: number, ponds: readonly PondLink[], dt: number): void {
  field.update(eco.cells, ((2 * halfExtent) / GRID_SIZE) ** 2, dt)
  const zones = uniforms.uPonds.value as Vector4[]
  const levels = uniforms.uPondLevel.value as Vector4
  for (let i = 0; i < MAX_PONDS; i++) {
    const p = ponds[i]
    if (!p) {
      zones[i]!.set(0, 0, 0, 0)
      continue
    }
    const fill = pondFill(eco.ponds[p.id] ?? 0, p.capacity)
    zones[i]!.set(p.shape.x, p.shape.z, p.shape.radius, fill)
    levels.setComponent(i, pondLevel(p.shape, fill))
  }
  uniforms.uDrain.value = Math.max(0, eco.drainageWater) / (area * GRAVEL_POROSITY)
}

const inverse = new Matrix4()
const localRay = new Ray()
const probe = new Vector3()

/** Intersección con el campo de alturas por marcha y bisección: mucho más barata que probar 38 000 triángulos. */
function raycastHeightfield(mesh: Mesh, design: GroundDesign, raycaster: Raycaster, hits: Intersection[]): void {
  const box = mesh.geometry.boundingBox
  if (!box) return
  localRay.copy(raycaster.ray).applyMatrix4(inverse.copy(mesh.matrixWorld).invert())
  if (!box.containsPoint(localRay.origin)) {
    if (!localRay.intersectBox(box, probe)) return
  } else probe.copy(localRay.origin)
  const start = probe.distanceTo(localRay.origin)
  const span = box.min.distanceTo(box.max)
  const above = (t: number) => {
    localRay.at(t, probe)
    return probe.y - surfaceHeight(design, probe.x, probe.z)
  }
  const step = 0.03
  // Un rayo que entra por debajo de la superficie está viendo la pared, no la cara superior.
  if (above(start) < -0.03) return
  for (let t = start + step; t <= start + span; t += step) {
    if (above(t) > 0) continue
    let lo = t - step
    let hi = t
    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) / 2
      if (above(mid) > 0) lo = mid
      else hi = mid
    }
    localRay.at(hi, probe)
    if (!isInside(design.container, probe.x, Math.max(0, probe.y), probe.z, 0)) return
    const point = probe.clone().applyMatrix4(mesh.matrixWorld)
    const distance = raycaster.ray.origin.distanceTo(point)
    if (distance < raycaster.near || distance > raycaster.far) return
    const normal = surfaceNormalAt(design, probe.x, probe.z)
    hits.push({ distance, point, object: mesh, normal, face: { a: 0, b: 0, c: 0, normal: normal.clone(), materialIndex: 0 } })
    return
  }
}

/** Sustrato: sólido cerrado con relieve, estratos visibles tras el cristal y color según el agua de cada zona. */
export function TerrainMesh({ design, getEco, ...pointer }: TerrainMeshProps) {
  const { container, substrate, terrain, seed, elements } = design
  const ground = useMemo<GroundDesign>(() => ({ container, substrate, terrain }), [container, substrate, terrain])
  const halfExtent = footprintHalfExtent(container)

  const geometry = useMemo(() => buildTerrainGeometry(ground), [ground])
  useEffect(() => () => {
    geometry.top.dispose()
    geometry.wall.dispose()
  }, [geometry])

  const field = useMemo(() => new EcoField(), [])
  const contact = useMemo(() => new ContactField(), [])
  useEffect(() => () => {
    field.texture.dispose()
    contact.texture.dispose()
  }, [field, contact])
  useEffect(() => retainGroundTextures(), [])

  const kit = useMemo(() => {
    const uniforms = createGroundUniforms(groundTextures(), field, contact)
    const debris: DebrisMaterials = {
      crumbs: createGroundMaterial('debris', uniforms, { roughness: 0.96 }, { response: 0.8, grit: 0.42 }),
      pebbles: createGroundMaterial('debris', uniforms, { roughness: 0.74 }, { response: 0.3, grit: 0.22 }),
      leaves: createGroundMaterial('debris', uniforms, { roughness: 0.82, side: DoubleSide }, { response: 0.45, leaf: true }),
      twigs: createGroundMaterial('debris', uniforms, { roughness: 0.88 }, { response: 0.5, grit: 0.5 }),
    }
    return { uniforms, debris, top: createGroundMaterial('top', uniforms), wall: createGroundMaterial('wall', uniforms) }
  }, [field, contact])
  useLayoutEffect(() => applyGround(kit.uniforms, halfExtent, substrate), [kit, halfExtent, substrate])
  useEffect(() => () => {
    for (const m of [kit.top, kit.wall, ...Object.values(kit.debris)]) m.dispose()
  }, [kit])

  const ponds = useMemo<PondLink[]>(
    () => elements.filter(isWater).slice(0, MAX_PONDS).map((e) => ({ id: e.id, shape: pondShape(ground, e), capacity: pondCapacity(e) })),
    [elements, ground],
  )
  // Solo se recolocan las menudencias si cambia de verdad alguna charca, no al mover una planta.
  const zoneKey = JSON.stringify(ponds.map(({ shape }) => ({ x: shape.x, z: shape.z, radius: shape.radius })))
  const barren = isBarren(design)
  const debris = useMemo(() => buildDebris(ground, seed, JSON.parse(zoneKey) as PondZone[], kit.debris, barren), [ground, seed, zoneKey, kit, barren])
  useEffect(() => () => disposeDebris(debris), [debris])

  const area = footprintArea(container)
  useFrame((_, delta) => {
    syncGround(kit.uniforms, field, getEco(), halfExtent, area, ponds, delta)
    contact.update(design, halfExtent, getEco(), delta)
  })

  const raycast = useMemo(
    () => function (this: Mesh, raycaster: Raycaster, hits: Intersection[]) { raycastHeightfield(this, ground, raycaster, hits) },
    [ground],
  )

  return (
    // Sin sustrato no se dibuja nada, pero la base sigue recibiendo el puntero.
    <group name="terrain" visible={substrate.length > 0}>
      <mesh {...pointer} name="terrain-top" geometry={geometry.top} material={kit.top} raycast={raycast} castShadow receiveShadow />
      <mesh name="terrain-wall" geometry={geometry.wall} material={kit.wall} raycast={noRaycast} castShadow receiveShadow />
      {debris.map((m) => <primitive key={m.name} object={m} />)}
    </group>
  )
}

const noRaycast = () => undefined
