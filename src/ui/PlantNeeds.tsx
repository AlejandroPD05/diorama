import { SPECIES } from '@/domain/species'
import type { PlantSpeciesId } from '@/domain/types'
import { dailyMeanLight, plantConditions } from '@/ecology'
import { getEco, useStudio } from '@/state/studio'
import { type Conditions, describeNeed, needsOf } from './vegetation'

const capital = (s: string) => s[0]!.toUpperCase() + s.slice(1)

/** Lo que pide una especie frente a lo que hay. Informa y no impide nada. En el modo creativo no hay condiciones que comparar. */
function Needs({ id, species, conditions }: { id?: string; species: PlantSpeciesId; conditions: Conditions | null }) {
  const creative = useStudio((s) => s.mode === 'creative')
  return (
    <div id={id} className="text-[14px] leading-5">
      <p className="text-muted">{SPECIES[species].description}</p>
      {!creative && conditions && (
        <ul aria-label="Lo que necesita" className="mt-1.5 grid gap-0.5">
          {needsOf(species, conditions).map((need) => {
            const { name, verdict, figures } = describeNeed(need)
            return (
              <li key={need.key} data-need={need.state} className="tabular flex flex-wrap justify-between gap-x-2">
                <span className={need.state === 'ok' ? '' : 'text-clay'}>{capital(name)}: <span className="font-bold">{verdict}</span><span className="sr-only">. Hay </span></span>
                <span className="text-muted">{figures}</span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/** Condiciones medias del terrario, para una especie que aún no está plantada. */
export function useTerrariumConditions(): Conditions {
  const { soilMoisture, airHumidity, airTemperature } = useStudio((s) => s.snapshot.summary)
  const environment = useStudio((s) => s.design.environment)
  return { light: dailyMeanLight(environment), soil: soilMoisture, air: airHumidity, temperature: airTemperature }
}

export function SpeciesNeeds({ id, species }: { id: string; species: PlantSpeciesId }) {
  return <Needs id={id} species={species} conditions={useTerrariumConditions()} />
}

/** Con lo que recibe una planta en su sitio. */
export function PlantNeeds({ id, species }: { id: string; species: PlantSpeciesId }) {
  // La instantánea marca cuándo volver a leer el ecosistema, que es mutable.
  useStudio((s) => s.snapshot)
  const design = useStudio((s) => s.design)
  return <Needs species={species} conditions={plantConditions(getEco(), design, id)} />
}
