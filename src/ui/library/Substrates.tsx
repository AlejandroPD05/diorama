import { SUBSTRATES } from '@/domain/catalog'
import { hasGround, maxSubstrate } from '@/domain/placement'
import { substrateThickness } from '@/domain/terrain'
import type { SubstrateLayer, SubstrateMaterial } from '@/domain/types'
import { useEditor } from '@/state/editor'
import { useStudio } from '@/state/studio'
import { Field } from '../Field'
import { Icon } from '../Icon'
import { thumbnail } from '../thumbnails'

const MIN_LAYER = 0.04
const NEW_LAYER = 0.12
const MAX_LAYERS = 8
const MATERIALS = Object.keys(SUBSTRATES) as SubstrateMaterial[]

const iconButton = 'grid size-8 place-items-center rounded-md hover:bg-line disabled:opacity-35 disabled:hover:bg-transparent'

/** Las capas, de arriba abajo como se ven a través del cristal, y el modelado del relieve. */
export function Substrates() {
  const design = useStudio((s) => s.design)
  const setSubstrate = useEditor((s) => s.setSubstrate)
  const layers = design.substrate
  const free = Math.max(0, maxSubstrate(design.container) - substrateThickness(layers))

  const swap = (i: number, j: number) => {
    const next: SubstrateLayer[] = [...layers]
    ;[next[i], next[j]] = [next[j]!, next[i]!]
    setSubstrate(next)
  }
  return (
    <div className="grid gap-4">
      <ol className="grid gap-3" aria-label="Capas, de arriba abajo">
        {layers.map((layer, i) => ({ layer, i })).reverse().map(({ layer, i }) => {
          const { name } = SUBSTRATES[layer.material]
          return (
            // El orden es la identidad de la capa: dos capas del mismo material son legítimas.
            <li key={i} className="flex gap-3">
              <img src={thumbnail(layer.material)} alt="" className="h-14 w-11 shrink-0 rounded object-cover" />
              <div className="min-w-0 grow">
                <div className="flex items-center">
                  <span className="grow font-bold">{name}</span>
                  <button type="button" className={iconButton} disabled={i === layers.length - 1} onClick={() => swap(i, i + 1)} aria-label={`Subir la capa de ${name.toLowerCase()}`}>
                    <Icon name="chevron" className="size-4 -rotate-90" />
                  </button>
                  <button type="button" className={iconButton} disabled={i === 0} onClick={() => swap(i, i - 1)} aria-label={`Bajar la capa de ${name.toLowerCase()}`}>
                    <Icon name="chevron" className="size-4 rotate-90" />
                  </button>
                  <button type="button" className={iconButton} disabled={layers.length === 1} onClick={() => setSubstrate(layers.filter((_, k) => k !== i))} aria-label={`Quitar la capa de ${name.toLowerCase()}`}>
                    <Icon name="trash" className="size-4" />
                  </button>
                </div>
                <Field label="Grosor" unit="cm" value={layer.thickness * 10} min={MIN_LAYER * 10} max={Math.max(MIN_LAYER, layer.thickness + free) * 10} step={0.1}
                  onChange={(cm) => setSubstrate(layers.map((l, k) => (k === i ? { ...l, thickness: cm / 10 } : l)), `capa:${i}`)} />
              </div>
            </li>
          )
        })}
      </ol>
      <div>
        <p className="mb-2 text-muted">Añadir encima</p>
        <div className="grid grid-cols-4 gap-2">
          {MATERIALS.map((material) => (
            <button key={material} type="button" title={SUBSTRATES[material].detail} disabled={free < MIN_LAYER || layers.length >= MAX_LAYERS}
              onClick={() => setSubstrate([...layers, { material, thickness: Math.min(NEW_LAYER, free) }])}
              className="grid gap-1 rounded-md text-[15px] hover:text-forest disabled:opacity-40">
              <img src={thumbnail(material)} alt="" className="h-10 w-full rounded object-cover" />
              {SUBSTRATES[material].name}
            </button>
          ))}
        </div>
        {free < MIN_LAYER && <p className="mt-2 text-[15px] text-muted">El sustrato ya ocupa todo lo que admite este recipiente.</p>}
      </div>
      <Relief />
    </div>
  )
}

function Relief() {
  const tool = useEditor((s) => s.tool)
  const setTool = useEditor((s) => s.setTool)
  const ground = useStudio((s) => hasGround(s.design))
  const sculpting = tool.kind === 'sculpt' ? tool : null
  const choose = (direction: 1 | -1) =>
    setTool(sculpting?.direction === direction ? { kind: 'select' } : { kind: 'sculpt', direction, radius: sculpting?.radius ?? 0.4 })
  return (
    <div className="border-t border-line pt-3">
      <p className="mb-2 font-bold">Relieve</p>
      <div className="grid grid-cols-2 gap-2">
        {([[1, 'Elevar'], [-1, 'Hundir']] as const).map(([direction, label]) => (
          <button key={label} type="button" disabled={!ground} aria-pressed={sculpting?.direction === direction} onClick={() => choose(direction)}
            className={`h-10 rounded-md border font-medium disabled:opacity-40 ${sculpting?.direction === direction ? 'border-ink bg-ink text-paper' : 'border-line hover:border-muted'}`}>
            {label}
          </button>
        ))}
      </div>
      {!ground && <p className="mt-2 text-[15px] text-muted">Añade una capa para poder darle forma.</p>}
      {sculpting && ground && <div className="mt-2"><Field label="Radio del pincel" unit="cm" value={sculpting.radius * 10} min={1.5} max={9} step={0.5} onChange={(cm) => setTool({ ...sculpting, radius: cm / 10 })} /></div>}
    </div>
  )
}
