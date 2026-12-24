import { useEffect, useMemo } from 'react'
import { BufferAttribute, BufferGeometry, Color, DoubleSide, MeshBasicMaterial } from 'three'
import { surfaceHeight } from '@/domain/terrain'
import type { DioramaDesign } from '@/domain/types'
import { RENDER_ORDER } from '../contracts'

const SEGMENTS = 96
const WIDTH = 0.03
const LIFT = 0.018

export const RING_COLOR = { selected: '#f4ecd2', valid: '#cfe3bd', invalid: '#e0704a', brush: '#f4ecd2', water: '#a9d3e6' } as const

interface Props {
  design: Pick<DioramaDesign, 'substrate' | 'terrain'>
  x: number
  z: number
  radius: number
  color: string
}

/** Anillo que se ciñe al relieve. Se dibuja dos veces: entero y tenue, y nítido donde no lo tapa nada. */
export function GroundRing({ design, x, z, radius, color }: Props) {
  const { substrate, terrain } = design
  const geometry = useMemo(() => {
    const g = new BufferGeometry()
    const index: number[] = []
    for (let i = 0; i < SEGMENTS; i++) {
      const a = i * 2
      const b = ((i + 1) % SEGMENTS) * 2
      index.push(a, a + 1, b, a + 1, b + 1, b)
    }
    g.setIndex(index)
    g.setAttribute('position', new BufferAttribute(new Float32Array(SEGMENTS * 6), 3))
    return g
  }, [])
  const materials = useMemo(() => {
    const shared = { transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false } as const
    return { clear: new MeshBasicMaterial({ ...shared, opacity: 0.95 }), hidden: new MeshBasicMaterial({ ...shared, opacity: 0.45, depthTest: false }) }
  }, [])
  useEffect(() => () => {
    geometry.dispose()
    materials.clear.dispose()
    materials.hidden.dispose()
  }, [geometry, materials])

  useEffect(() => {
    const p = geometry.getAttribute('position') as BufferAttribute
    for (let i = 0; i < SEGMENTS; i++) {
      const a = (i / SEGMENTS) * Math.PI * 2
      for (const side of [0, 1]) {
        const r = radius + (side - 0.5) * WIDTH
        const px = x + Math.cos(a) * r
        const pz = z + Math.sin(a) * r
        p.setXYZ(i * 2 + side, px, surfaceHeight({ substrate, terrain }, px, pz) + LIFT, pz)
      }
    }
    p.needsUpdate = true
    geometry.computeBoundingSphere()
  }, [geometry, substrate, terrain, x, z, radius])
  useEffect(() => {
    const c = new Color(color)
    materials.clear.color.copy(c)
    materials.hidden.color.copy(c)
  }, [materials, color])

  return (
    <>
      <mesh geometry={geometry} material={materials.hidden} renderOrder={RENDER_ORDER.particles} raycast={noRaycast} />
      <mesh geometry={geometry} material={materials.clear} renderOrder={RENDER_ORDER.particles + 1} raycast={noRaycast} />
    </>
  )
}

const noRaycast = () => undefined
