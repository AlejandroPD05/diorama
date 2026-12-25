import { useRef, useState } from 'react'
import { YOUNG_PLANT_SIZE } from '@/domain/extent'
import { useProjects } from '@/state/projects'
import { getEco, useStudio } from '@/state/studio'
import { beforeReplanting, describeDeaths, describeSoil, readDeaths } from './deaths'
import { focusPanel, useFocusReturn } from './focus'
import { useLibrary } from './library/store'
import { restartEffect } from './restart'

const button = 'h-10 rounded-md border border-line px-3 font-medium hover:border-muted active:translate-y-px'

/** Pregunta antes de volver al primer día: es lo único de aquí que no se puede deshacer. */
function Restart({ onCancel }: { onCancel: () => void }) {
  const start = useProjects((s) => s.current?.start)
  return (
    <div className="grid gap-2">
      <p>{restartEffect(start)}</p>
      <div className="flex gap-2">
        <button type="button" autoFocus className={button} onClick={onCancel}>Cancelar</button>
        <button type="button" className={`${button} text-clay`} onClick={() => useProjects.getState().restart()}>Reiniciar</button>
      </div>
    </div>
  )
}

/** Cuando no queda ninguna planta viva: qué ha pasado y por dónde seguir. */
export function Aftermath() {
  const root = useFocusReturn<HTMLDivElement>('right')
  const [asking, setAsking] = useState(false)
  const back = useRef<HTMLButtonElement>(null)
  const { plants, summary } = useStudio((s) => s.snapshot)
  const { environment, substrate } = useStudio((s) => s.design)
  const deaths = readDeaths(getEco().events, plants)
  const warning = substrate.length > 0 && beforeReplanting(plants, deaths?.factors ?? [], summary, environment)
  return (
    <div ref={root} data-aftermath className="mb-3 grid gap-3">
      <p>{deaths ? describeDeaths(deaths) : 'No queda ninguna planta viva.'} {substrate.length > 0 && describeSoil(summary.soilMoisture)}</p>
      {warning && <p className="font-bold">{warning}</p>}
      <div className="grid gap-2">
        <button type="button" onClick={() => useStudio.getState().shape({ type: 'renew', ids: plants.map((p) => p.id), size: YOUNG_PLANT_SIZE })}
          className="h-10 rounded-md bg-forest px-3 font-bold text-on-forest hover:opacity-90 active:translate-y-px">
          {plants.length === 1 ? 'Replantar la misma' : 'Replantar las mismas'}
        </button>
        <button type="button" className={button} onClick={() => {
          useLibrary.getState().show('plant')
          focusPanel('left')
        }}>Elegir otras plantas</button>
        <button ref={back} type="button" aria-expanded={asking} className={button} onClick={() => setAsking(!asking)}>Volver al día 1</button>
      </div>
      {asking && <Restart onCancel={() => {
        setAsking(false)
        back.current?.focus()
      }} />}
    </div>
  )
}
