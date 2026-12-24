import { useEffect } from 'react'
import { CATEGORY_NAME, catalogItem } from '@/domain/catalog'
import { footprintHalfExtent } from '@/domain/containers'
import { elementBounds } from '@/domain/extent'
import { placementProblem } from '@/domain/placement'
import { SPECIES } from '@/domain/species'
import { isPlant, type DioramaElement } from '@/domain/types'
import type { PlantState } from '@/ecology/types'
import { describeProblem, SCALE_RANGE, useEditor } from '@/state/editor'
import { useStudio } from '@/state/studio'
import { Field } from './Field'
import { useFocusReturn } from './focus'
import { centimetres, healthLabel, percent, STRESS_LABEL } from './format'
import { Icon } from './Icon'
import { Section } from './Panel'
import { thumbnail } from './thumbnails'

const DEGREES = 180 / Math.PI
const button = 'flex h-10 items-center justify-center gap-2 rounded-md border border-line font-medium hover:border-muted active:translate-y-px'

function PlantStatus({ plant }: { plant: PlantState }) {
  if (!plant.alive) return <p className="text-clay">Ha muerto y se está descomponiendo.</p>
  return (
    <p>
      {healthLabel(plant.health)}, al {percent(plant.size)} de su tamaño.
      {plant.stress >= 0.3 && plant.limiting && <span className="text-clay"> Su mayor problema: {STRESS_LABEL[plant.limiting]}.</span>}
    </p>
  )
}

export function Inspector() {
  const selectedId = useEditor((s) => s.selectedId)
  const design = useStudio((s) => s.design)
  const plant = useStudio((s) => s.snapshot.plants.find((p) => p.id === selectedId))
  const element = design.elements.find((e) => e.id === selectedId)
  // Si el panel estaba desplazado, vuelve arriba: ahí está lo que se acaba de seleccionar.
  useEffect(() => {
    if (selectedId) document.getElementById('inspector')?.scrollIntoView({ block: 'nearest' })
  }, [selectedId])
  if (!element) return null
  const problem = placementProblem(design, element, plant)
  return (
    <Section id="inspector" title="Elemento seleccionado">
      <Properties element={element} plant={plant} />
      {problem && <p className="mt-3 text-clay">{describeProblem(problem)}</p>}
    </Section>
  )
}

function Properties({ element, plant }: { element: DioramaElement; plant?: PlantState }) {
  const transform = useEditor((s) => s.transform)
  const duplicate = useEditor((s) => s.duplicate)
  const remove = useEditor((s) => s.remove)
  const container = useStudio((s) => s.design.container)
  const creative = useStudio((s) => s.mode === 'creative')
  const grow = useEditor((s) => s.grow)
  const { radius, height } = elementBounds(element, plant)
  const [minScale, maxScale] = SCALE_RANGE[element.category]
  const [pitch, yaw, roll] = element.rotation
  const reach = footprintHalfExtent(container) * 10
  const isWater = element.category === 'water'
  const isMineral = element.category === 'rock' || element.category === 'wood'
  const root = useFocusReturn<HTMLDivElement>('right')
  return (
    <div ref={root} className="grid gap-3">
      <div className="flex gap-3">
        <img src={thumbnail(element.variant)} alt="" className="size-16 shrink-0 object-contain" />
        <div>
          <p className="font-bold">{catalogItem(element.variant).name}</p>
          {isPlant(element) ? <p className="font-serif text-muted italic">{SPECIES[element.variant].scientific}</p> : element.category !== 'rock' && <p className="text-muted">{CATEGORY_NAME[element.category]}</p>}
          <p className="tabular text-muted">{isWater ? `${centimetres(radius * 20)} de ancho` : `${centimetres(height * 10)} de alto, ${centimetres(radius * 20)} de ancho`}</p>
        </div>
      </div>
      {plant && <PlantStatus plant={plant} />}
      <div>
        <Field label="Tamaño" unit="%" value={element.scale * 100} min={minScale * 100} max={maxScale * 100} step={1} onChange={(v) => transform({ scale: v / 100 })} />
        {creative && plant?.alive && <Field label="Crecimiento" unit="%" value={plant.size * 100} min={5} max={100} step={1} onChange={(v) => grow([plant.id], v / 100, `${plant.id}:growth`)} />}
        {!isWater && <Field label="Giro" unit="°" value={(((yaw * DEGREES) % 360) + 360) % 360} min={0} max={360} step={1} onChange={(v) => transform({ rotation: [pitch, v / DEGREES, roll] })} />}
        {isMineral && <Field label="Inclinación" unit="°" value={roll * DEGREES} min={-60} max={60} step={1} onChange={(v) => transform({ rotation: [pitch, yaw, v / DEGREES] })} />}
        {!isWater && <Field label="Altura" unit="cm" value={element.yOffset * 10} min={-3} max={8} step={0.1} onChange={(v) => transform({ yOffset: v / 10 })} />}
        <Field compact label="Posición horizontal" unit="cm" value={element.x * 10} min={-reach} max={reach} step={0.1} onChange={(v) => transform({ x: v / 10 })} />
        <Field compact label="Posición en fondo" unit="cm" value={element.z * 10} min={-reach} max={reach} step={0.1} onChange={(v) => transform({ z: v / 10 })} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={button} onClick={duplicate}><Icon name="copy" className="size-4.5" /> Duplicar</button>
        <button type="button" className={`${button} text-clay`} onClick={remove}><Icon name="trash" className="size-4.5" /> Eliminar</button>
      </div>
      <p className="text-[14px] text-muted">Arrástralo sobre el terreno o usa las flechas. Supr lo elimina.</p>
    </div>
  )
}
