import { FAUNA, FAUNA_IDS } from '@/domain/fauna'
import { SPECIES } from '@/domain/species'
import { fertilizerUnits } from '@/ecology'
import { useEditor } from '@/state/editor'
import { useStudio } from '@/state/studio'
import { celsius, count, decimal, healthLabel, milliliters, percent, STRESS_LABEL } from './format'
import { Diagnoses, General } from './General'
import { Icon } from './Icon'
import { Inspector } from './Inspector'
import { Instrument } from './Instrument'
import { Balance } from './modes/Balance'
import { Environment, ForcedConditions } from './modes/Conditions'
import { Growth } from './modes/Growth'
import { ModePicker } from './modes/ModePicker'
import { Panel, Section } from './Panel'
import { groupBySpecies, optimumBand } from './vegetation'

function Readings() {
  const { summary, plants } = useStudio((s) => s.snapshot)
  return (
    <div className="grid gap-3.5">
      <Instrument label="Temperatura del aire" value={summary.airTemperature} display={celsius(summary.airTemperature)} min={0} max={45} band={optimumBand(plants, 'temperature')} />
      <Instrument label="Humedad del aire" value={summary.airHumidity} display={percent(summary.airHumidity)} band={optimumBand(plants, 'airHumidity')} warnAbove={false} />
      <Instrument label="Humedad del sustrato" value={summary.soilMoisture} display={percent(summary.soilMoisture)} band={optimumBand(plants, 'soilMoisture')} />
      <Instrument label="Luz en el suelo" value={summary.light} display={decimal(summary.light)} max={1.5} />
      <Instrument label="Nutrientes" value={summary.nutrients} display={percent(summary.nutrients)} max={1.5} />
      <p className="text-[14px] text-muted">La franja verde marca lo que piden las plantas que hay ahora.</p>
    </div>
  )
}

function Watering() {
  const { water, setDose, setTool } = useEditor.getState()
  const dose = useEditor((s) => (s.aim ? s.dose.spot : s.dose.all))
  const aiming = useEditor((s) => s.tool.kind === 'water')
  const ground = useStudio((s) => s.design.substrate.length > 0)
  const act = useStudio((s) => s.act)
  /** Mililitros que rebasan la capa de drenaje. Por debajo de uno no hay nada que sacar. */
  const spare = useStudio((s) => s.snapshot.summary.surplusWater * 1000)
  const saturated = useStudio((s) => s.snapshot.diagnoses.some((d) => d.kind === 'waterlogged-base' || d.kind === 'waterlogging'))
  return (
    <div className="grid grid-cols-2 gap-2">
      <label className="col-span-2">
        <span className="flex justify-between text-muted">Riego <span className="tabular font-bold text-ink">{milliliters(dose * 1000)}</span></span>
        <input type="range" min={20} max={400} step={20} value={Math.round(dose * 1000)} onChange={(e) => setDose(Number(e.target.value) / 1000)} />
      </label>
      <button type="button" onClick={water}
        className="flex h-10 items-center justify-center gap-2 rounded-md bg-forest px-4 font-bold text-on-forest hover:opacity-90 active:translate-y-px">
        <Icon name="drop" className="size-4" /> {aiming ? 'Regar ahí' : 'Regar'}
      </button>
      <button type="button" disabled={!ground} aria-pressed={aiming} data-catalog="water" onClick={() => setTool({ kind: aiming ? 'select' : 'water' })} title="Riega solo donde pulses sobre el terreno"
        className={`h-10 rounded-md border font-medium disabled:opacity-45 ${aiming ? 'border-ink bg-ink text-paper' : 'border-line hover:border-muted'}`}>
        Elegir dónde
      </button>
      <button type="button" aria-disabled={spare < 1} onClick={() => spare >= 1 && act({ type: 'drain' })} title="Saca el agua que sobra en el fondo"
        className="col-span-2 h-10 rounded-md border border-line font-medium hover:border-muted active:translate-y-px aria-disabled:opacity-45 aria-disabled:hover:border-line aria-disabled:active:translate-y-0">
        {spare < 1 ? 'No sobra agua en el fondo' : `Retirar ${milliliters(spare)} que sobran`}
      </button>
      <p role="status" className={saturated ? 'col-span-2 text-[15px] text-clay' : 'sr-only'}>{saturated ? 'El suelo no admite más agua: lo que riegues encharcará las raíces.' : ''}</p>
    </div>
  )
}

/** Lo que sube la fertilidad media con cada aportación. */
const FERTILIZER_RISE = 0.25

function Fertilizing() {
  const act = useStudio((s) => s.act)
  const fertile = useStudio((s) => s.snapshot.summary.nutrients >= 1)
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-muted">Abono {fertile && <span className="block text-[14px]">El suelo ya es fértil.</span>}</span>
      <button type="button" disabled={fertile} onClick={() => act({ type: 'fertilize', units: fertilizerUnits(useStudio.getState().design, FERTILIZER_RISE) })}
        className="h-10 rounded-md border border-line px-4 font-bold hover:border-muted active:translate-y-px disabled:opacity-45 disabled:hover:border-line">
        Abonar
      </button>
    </div>
  )
}

function Vegetation({ sizesOnly }: { sizesOnly?: boolean }) {
  const plants = useStudio((s) => s.snapshot.plants)
  const rows = groupBySpecies(plants)
  if (!rows.length) return <p className="text-muted">Todavía no hay plantas en este recipiente.</p>
  return (
    <ul className="grid gap-3">
      {rows.map((r) => (
        <li key={r.id}>
          <div className="flex items-baseline justify-between gap-3">
            <span>
              <span className="font-bold">{SPECIES[r.id].name}</span> <span className="font-serif text-muted italic">{SPECIES[r.id].scientific}</span>
            </span>
            <span className="tabular text-muted">{r.alive}{r.dead > 0 && ` + ${r.dead} ${r.dead === 1 ? 'muerta' : 'muertas'}`}</span>
          </div>
          <p className="text-[15px] text-muted">
            {r.alive === 0 ? 'Sin ejemplares vivos' : sizesOnly ? `Al ${percent(r.size)} de su tamaño` : `${healthLabel(r.health)}, al ${percent(r.size)} de su tamaño`}
            {!sizesOnly && r.limiting && <span className="text-clay">. El que peor está: {STRESS_LABEL[r.limiting]}</span>}
          </p>
        </li>
      ))}
    </ul>
  )
}

/** Fauna del suelo: cuántos hay de cada grupo y un botón para soltar una tanda. */
function SoilFauna() {
  const act = useStudio((s) => s.act)
  const fauna = useStudio((s) => s.snapshot.summary.fauna)
  const ground = useStudio((s) => s.design.substrate.length > 0)
  return (
    <ul className="grid gap-3">
      {FAUNA_IDS.map((id) => {
        const { name, scientific, description, dose } = FAUNA[id]
        const alive = Math.round(fauna[id])
        return (
          <li key={id} data-fauna={id}>
            <div className="flex items-baseline justify-between gap-3">
              <span><span className="font-bold">{name}</span> <span className="font-serif text-muted italic">{scientific}</span></span>
              <span className="tabular text-muted">{alive > 0 ? `Unos ${count(alive)}` : 'Ninguno'}</span>
            </div>
            <div className="mt-1 flex items-center justify-between gap-4">
              <p className="text-[15px] text-muted">{description}</p>
              <button type="button" disabled={!ground} aria-label={`Soltar ${dose} ${name.toLowerCase()}`} onClick={() => act({ type: 'introduce', fauna: id, count: dose })}
                className="h-10 shrink-0 rounded-md border border-line px-4 font-bold hover:border-muted active:translate-y-px disabled:opacity-45 disabled:hover:border-line">
                Soltar {dose}
              </button>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

function CalibrationStatus({ onOpen }: { onOpen: () => void }) {
  const calibration = useStudio((s) => s.design.calibration)
  const readings = calibration?.readings.length ?? 0
  return (
    <div>
      <p className="mb-3 text-[15px] text-muted">
        {calibration?.fit ? 'Este terrario usa un modelo ajustado a mediciones reales.' : readings ? `Hay ${readings === 1 ? 'una lectura anotada' : `${readings} lecturas anotadas`} sin usar todavía.` : '¿Tienes un terrario de verdad? El modelo puede ajustarse a lo que midas en él.'}
      </p>
      <button type="button" onClick={onOpen} className="h-10 rounded-md border border-line px-4 font-bold hover:border-muted active:translate-y-px">Calibrar</button>
    </div>
  )
}

export function EcosystemPanel({ onOpenProjection, onOpenCalibration }: { onOpenProjection: () => void; onOpenCalibration: () => void }) {
  const mode = useStudio((s) => s.mode)
  const setMode = useStudio((s) => s.setMode)
  return (
    <Panel side="right" title="Ecosistema" header={<ModePicker mode={mode} onPick={setMode} />}>
      <Inspector />
      {mode === 'creative' ? (
        <>
          <Section title="Porte de las plantas"><Growth /></Section>
          <Section title="Vegetación"><Vegetation sizesOnly /></Section>
        </>
      ) : (
        <>
          {mode === 'ecosystem' && <Section title="Equilibrio"><Balance /></Section>}
          {mode === 'experiment' && (
            <Section title="Proyecciones">
              <p className="mb-3 text-[15px] text-muted">Calcula qué sucedería si dejas de regar, cambias la luz, la temperatura… sin tocar el ecosistema.</p>
              <button type="button" onClick={onOpenProjection} className="flex h-10 items-center gap-2 rounded-md border border-hypothesis px-4 font-bold text-hypothesis hover:bg-hypothesis/10 active:translate-y-px">
                <Icon name="branch" className="size-4.5" /> ¿Y si…?
              </button>
            </Section>
          )}
          {mode === 'experiment' && <Section title="Condiciones"><div className="grid gap-4"><Watering /><ForcedConditions /><Environment /></div></Section>}
          <Section title="Estado general"><General /></Section>
          <Section title="Diagnósticos"><Diagnoses /></Section>
          <Section title="Mediciones"><Readings /></Section>
          {mode === 'ecosystem' && <Section title="Cuidados"><div className="grid gap-4"><Watering /><Fertilizing /><Environment /></div></Section>}
          <Section title="Fauna del suelo"><SoilFauna /></Section>
          <Section title="Vegetación"><Vegetation /></Section>
          <Section title="Mediciones reales"><CalibrationStatus onOpen={onOpenCalibration} /></Section>
        </>
      )}
    </Panel>
  )
}
