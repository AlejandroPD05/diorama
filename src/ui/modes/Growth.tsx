import { YOUNG_PLANT_SIZE } from '@/domain/extent'
import { useEditor } from '@/state/editor'
import { useStudio } from '@/state/studio'

const button = 'h-10 rounded-md border border-line px-2 font-medium hover:border-muted active:translate-y-px'
const STAGES = [{ label: 'Jóvenes', size: YOUNG_PLANT_SIZE }, { label: 'Medianas', size: 0.7 }, { label: 'Adultas', size: 1 }]

/** Modo creativo: el porte de las plantas se elige, no se espera. */
export function Growth() {
  const plants = useStudio((s) => s.snapshot.plants)
  const grow = useEditor((s) => s.grow)
  if (!plants.length) return <p className="text-muted">Coloca alguna planta para elegir su porte.</p>
  return (
    <div className="grid gap-3">
      <div role="group" aria-label="Porte de todas las plantas" className="grid grid-cols-3 gap-2">
        {STAGES.map((s) => <button key={s.label} type="button" className={button} onClick={() => grow(plants.map((p) => p.id), s.size)}>{s.label}</button>)}
      </div>
      <p className="text-[14px] text-muted">Vale para todas. Para una sola, selecciónala.</p>
    </div>
  )
}
