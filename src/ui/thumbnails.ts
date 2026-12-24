import type { ContainerKind } from '@/domain/types'
import { CONTAINERS, interiorRadiusAt } from '@/domain/containers'

/** Miniaturas tomadas de los modelos y texturas reales con `npm run thumbnails`. */
const files = import.meta.glob<string>('@/assets/catalog/*.webp', { eager: true, import: 'default', query: '?url' })
const urls = Object.fromEntries(Object.entries(files).map(([path, url]) => [path.split('/').at(-1)!.replace('.webp', ''), url]))
export const thumbnail = (id: string): string | undefined => urls[id]

/** Silueta del recipiente, calculada con el mismo perfil que usa la escena (unidades: dm). */
export function containerOutline(kind: ContainerKind): string {
  const { height, footprint } = CONTAINERS[kind]
  const half = (y: number) => (footprint.shape === 'rect' ? footprint.halfX : interiorRadiusAt(kind, y))
  const steps = 40
  const right = Array.from({ length: steps + 1 }, (_, i) => {
    const y = (i / steps) * height
    return `${half(y).toFixed(3)},${(height - y).toFixed(3)}`
  })
  const left = right.toReversed().map((p) => `-${p}`)
  return `M${right.join('L')}L${left.join('L')}Z`
}
