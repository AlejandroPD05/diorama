import { YOUNG_PLANT_SIZE } from '@/domain/extent'
import { useStudio } from '@/state/studio'
import { useFocusReturn } from './focus'

/** Pone ejemplares jóvenes de la misma especie donde han muerto plantas. */
export function ReplaceDead() {
  const root = useFocusReturn<HTMLButtonElement>('right')
  const plants = useStudio((s) => s.snapshot.plants)
  const shape = useStudio((s) => s.shape)
  const dead = plants.filter((p) => !p.alive).map((p) => p.id)
  return (
    <button ref={root} type="button" onClick={() => shape({ type: 'renew', ids: dead, size: YOUNG_PLANT_SIZE })}
      className="mt-3 h-10 w-full rounded-md border border-line px-3 font-medium hover:border-muted active:translate-y-px">
      {dead.length === 1 ? 'Sustituir la planta muerta' : `Sustituir las ${dead.length} plantas muertas`}
    </button>
  )
}
