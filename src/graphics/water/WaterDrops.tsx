import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { type InstancedMesh, Matrix4, MeshStandardMaterial, SphereGeometry } from 'three'
import { createRng } from '@/core/rng'
import { CONTAINERS, isInside } from '@/domain/containers'
import { surfaceHeight } from '@/domain/terrain'
import type { ContainerKind, DioramaDesign } from '@/domain/types'
import { useEditor } from '@/state/editor'
import { pace } from '../pace/signal'
import { detail } from '../shared/detail'

/** Sin tarjeta gráfica hay menos gotas y menos fotogramas en los que verlas: son mayores, más alargadas y caen más repartidas (s). */
const LOOK = { full: { count: 90, size: 1, length: 1.7, spread: 0.5 }, light: { count: 40, size: 1.7, length: 3.2, spread: 0.9 } }
const FALL = 1.1
const GRAVITY = 16
const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)')
const matrix = new Matrix4()

/** Altura desde la que puede caer una gota sin atravesar el cristal; 0 si no cabe. */
function headroom(kind: ContainerKind, x: number, z: number, ground: number): number {
  for (let fall = Math.min(FALL, CONTAINERS[kind].height - ground - 0.05); fall > 0.1; fall -= 0.1) if (isInside(kind, x, ground + fall, z, 0.05)) return fall
  return 0
}

interface Drop { x: number; z: number; ground: number; fall: number; delay: number; size: number }

/** Gotas que caen al regar. Solo ilustran: el agua ya la ha recibido el modelo. */
export function WaterDrops({ design }: { design: DioramaDesign }) {
  const { count, size, length, spread } = detail.light ? LOOK.light : LOOK.full
  const mesh = useRef<InstancedMesh>(null)
  const drops = useRef<Drop[]>([])
  const time = useRef(0)
  const { geometry, material } = useMemo(() => ({
    geometry: new SphereGeometry(1, 6, 5).scale(0.55, length, 0.55),
    material: new MeshStandardMaterial({ color: '#cfe0e4', roughness: 0.08, metalness: 0.1 }),
  }), [length])
  useEffect(() => () => {
    geometry.dispose()
    material.dispose()
  }, [geometry, material])

  useEffect(() => useEditor.subscribe(({ pour }, before) => {
    if (!pour || pour === before.pour || REDUCED_MOTION.matches) return
    const { next: random } = createRng(pour.id)
    const { x, z, radius } = pour
    drops.current = Array.from({ length: count }, () => {
      const angle = random() * Math.PI * 2
      const r = Math.sqrt(random()) * radius
      const px = x + Math.cos(angle) * r
      const pz = z + Math.sin(angle) * r
      const ground = Math.max(0, surfaceHeight(design, px, pz))
      return { x: px, z: pz, ground, fall: headroom(design.container, px, pz, ground), delay: random() * spread, size: (0.007 + random() * 0.007) * size }
    }).filter((d) => d.fall > 0)
    time.current = 0
  }), [design, count, size, spread])

  useFrame((_, dt) => {
    const m = mesh.current
    if (!m) return
    m.visible = drops.current.length > 0
    if (!m.visible) return
    // También en el último fotograma, para borrar las que quedaban.
    pace.repaint = true
    time.current += Math.min(dt, 0.05)
    let falling = 0
    for (const d of drops.current) {
      const t = time.current - d.delay
      const y = d.fall - (GRAVITY * t * t) / 2
      if (y <= 0) continue
      if (t > 0) m.setMatrixAt(falling, matrix.makeScale(d.size, d.size, d.size).setPosition(d.x, d.ground + y, d.z))
      if (t > 0) falling++
      else m.setMatrixAt(falling, matrix.makeScale(0, 0, 0))
    }
    m.count = falling
    m.instanceMatrix.needsUpdate = true
    if (time.current > 1.5) drops.current = []
  })
  return <instancedMesh ref={mesh} args={[geometry, material, count]} visible={false} frustumCulled={false} raycast={noRaycast} />
}

const noRaycast = () => undefined
