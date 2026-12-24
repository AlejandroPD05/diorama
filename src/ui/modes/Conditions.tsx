import type { EnvironmentSettings } from '@/domain/types'
import { useStudio } from '@/state/studio'
import { celsius, decimal, hours, percent } from '../format'

interface SliderProps { label: string; value: number; min: number; max: number; step: number; format: (v: number) => string; disabled?: boolean; onChange: (v: number) => void }

export function Slider({ label, value, min, max, step, format, disabled, onChange }: SliderProps) {
  return (
    <label className={disabled ? 'opacity-45' : ''}>
      <span className="flex justify-between text-muted">{label} <span className="tabular font-bold text-ink">{format(value)}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} disabled={disabled} aria-valuetext={format(value)} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  )
}

type SettingKey = Exclude<keyof EnvironmentSettings, 'heldHumidity'>
const CONTROLS: { key: SettingKey; label: string; min: number; max: number; step: number; format: (v: number) => string }[] = [
  { key: 'roomTemperature', label: 'Temperatura de la sala', min: 2, max: 40, step: 0.5, format: celsius },
  { key: 'lightIntensity', label: 'Intensidad de la luz', min: 0, max: 1.5, step: 0.05, format: decimal },
  { key: 'photoperiod', label: 'Horas de luz', min: 0, max: 24, step: 0.5, format: hours },
  { key: 'ventilation', label: 'Apertura de la tapa', min: 0, max: 1, step: 0.01, format: percent },
]

export function Environment() {
  const environment = useStudio((s) => s.design.environment)
  const setEnvironment = useStudio((s) => s.setEnvironment)
  return (
    <div className="grid gap-2">
      {CONTROLS.map(({ key, ...c }) => <Slider key={key} {...c} value={environment[key]} onChange={(v) => setEnvironment({ [key]: v })} />)}
    </div>
  )
}

/** Lo que en un terrario real no se puede tocar a voluntad: agua del suelo, nutrientes y humedad del aire. */
export function ForcedConditions() {
  const { soilMoisture, nutrients, airHumidity } = useStudio((s) => s.snapshot.summary)
  const held = useStudio((s) => s.design.environment.heldHumidity)
  const hasGround = useStudio((s) => s.design.substrate.length > 0)
  const setEnvironment = useStudio((s) => s.setEnvironment)
  const act = useStudio((s) => s.act)
  return (
    <div className="grid gap-2">
      <Slider label="Humedad del sustrato" value={soilMoisture} min={0} max={1.2} step={0.01} format={percent} disabled={!hasGround} onChange={(value) => act({ type: 'set', metric: 'soil', value })} />
      <Slider label="Nutrientes" value={nutrients} min={0} max={1.5} step={0.01} format={percent} disabled={!hasGround} onChange={(value) => act({ type: 'set', metric: 'nutrients', value })} />
      <Slider label="Humedad del aire" value={held ?? airHumidity} min={0} max={1} step={0.01} format={percent} onChange={(v) => setEnvironment({ heldHumidity: v })} />
      <label className="flex cursor-pointer items-center gap-2">
        <input type="checkbox" checked={held !== null} className="size-4 accent-forest" onChange={(e) => setEnvironment({ heldHumidity: e.target.checked ? Math.round(airHumidity * 100) / 100 : null })} />
        Mantener fija la humedad del aire
      </label>
      <p className="text-[14px] text-muted">El sustrato y los nutrientes parten del valor que elijas y siguen su curso. El aire se renueva en minutos: solo cambia si se mantiene fijo.</p>
    </div>
  )
}
