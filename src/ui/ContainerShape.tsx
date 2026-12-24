import { CONTAINERS } from '@/domain/containers'
import type { ContainerKind } from '@/domain/types'
import { containerOutline } from './thumbnails'

/** Silueta a escala: comparando las cuatro se ve cuál es más alta o más ancha. */
export function ContainerShape({ kind, className }: { kind: ContainerKind; className: string }) {
  return (
    <svg viewBox="-1.8 -0.1 3.6 3.4" preserveAspectRatio="xMidYMax meet" className={className} aria-hidden="true">
      <path d={containerOutline(kind)} transform={`translate(0 ${3.2 - CONTAINERS[kind].height})`} className="fill-sage/25 stroke-forest" strokeWidth={0.05} strokeLinejoin="round" />
    </svg>
  )
}
