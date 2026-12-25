import { Fragment, useMemo, useState } from 'react'
import { biomeOf } from '@/domain/biomes'
import { CATALOG, matches, SUBSTRATES, TRAIT_NAME, traitsOf, type CatalogItem, type PlantTrait } from '@/domain/catalog'
import { CONTAINERS } from '@/domain/containers'
import { SPECIES } from '@/domain/species'
import type { ContainerKind } from '@/domain/types'
import { useEditor } from '@/state/editor'
import { useStudio } from '@/state/studio'
import { Panel, Section } from '../Panel'
import { SpeciesNeeds } from '../PlantNeeds'
import { ContainerShape } from '../ContainerShape'
import { isSpecies } from '../names'
import { thumbnail } from '../thumbnails'
import { CATEGORIES, useLibrary, type CategoryId } from './store'
import { Substrates } from './Substrates'

const KINDS = Object.keys(CONTAINERS) as ContainerKind[]
const TRAITS = Object.keys(TRAIT_NAME) as PlantTrait[]
/** Texto en el que se busca: también valen el nombre científico y los rasgos. */
const searchText = (i: CatalogItem) => (isSpecies(i.id) ? [i.name, i.detail, SPECIES[i.id].scientific, ...traitsOf(i.id).map((t) => TRAIT_NAME[t])] : [i.name, i.detail])

/** En pantallas estrechas, una sola fila que se desplaza de lado. */
const chips = '-mx-1 flex studio:flex-wrap max-studio:overflow-x-auto max-studio:whitespace-nowrap'
const cards = 'grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-2'
const chip = (on: boolean) => `h-8 shrink-0 rounded-md px-2.5 text-[15px] font-medium ${on ? 'bg-ink text-paper' : 'text-muted hover:bg-line hover:text-ink'}`

function Containers({ kinds }: { kinds: ContainerKind[] }) {
  const current = useStudio((s) => s.design.container)
  const setContainer = useEditor((s) => s.setContainer)
  return (
    <div className={cards}>
      {kinds.map((kind) => (
        <button key={kind} type="button" aria-pressed={current === kind} title={CONTAINERS[kind].description} onClick={() => setContainer(kind)}
          className={`grid justify-items-center gap-1.5 rounded-lg border px-2 pt-3 pb-2 ${current === kind ? 'border-forest bg-sage/30 font-bold' : 'border-line hover:border-muted'}`}>
          <ContainerShape kind={kind} className="h-16 w-full" />
          {CONTAINERS[kind].name}
        </button>
      ))}
    </div>
  )
}

/** Primero las especies que viven a gusto en el bioma del terrario. */
function Species({ items }: { items: readonly CatalogItem[] }) {
  const biome = useStudio((s) => biomeOf(s.design))
  const suited = (i: CatalogItem) => isSpecies(i.id) && biome.species.includes(i.id)
  const groups = [{ title: `Para un terrario ${biome.name.toLowerCase()}`, items: items.filter(suited) }, { title: 'De otros climas', items: items.filter((i) => !suited(i)) }]
  return groups.map((g) => g.items.length > 0 && (
    <div key={g.title} className="mb-4 last:mb-0">
      <p className="mb-2 text-[15px] text-muted">{g.title}</p>
      <Cards items={g.items} />
    </div>
  ))
}

/** Al elegir una especie del borde, su ficha saldría fuera de la vista. */
const reveal = (card: HTMLElement | null) => card?.scrollIntoView({ block: 'nearest' })

/** La ficha de la especie elegida ocupa la fila siguiente; `dense` evita que deje un hueco al lado de su tarjeta. */
function Cards({ items }: { items: readonly CatalogItem[] }) {
  const tool = useEditor((s) => s.tool)
  const startPlacing = useEditor((s) => s.startPlacing)
  const cancelDraft = useEditor((s) => s.cancelDraft)
  return (
    <ul className={`${cards} grid-flow-dense`}>
      {items.map((item) => {
        const active = tool.kind === 'place' && tool.variant === item.id
        return (
          <Fragment key={item.id}>
            <li>
              <button type="button" aria-pressed={active} aria-describedby={active && isSpecies(item.id) ? 'necesidades' : undefined} data-catalog={item.id} title={item.detail} onClick={() => (active ? cancelDraft() : startPlacing(item.id))}
                className={`grid h-full w-full justify-items-center gap-1 rounded-lg border px-2 pt-1 pb-2 leading-tight ${active ? 'border-forest bg-sage/30 font-bold' : 'border-line hover:border-muted'}`}>
                <img src={thumbnail(item.id)} alt="" width={112} height={88} className="h-22 w-full object-contain" />
                {item.name}
              </button>
            </li>
            {active && isSpecies(item.id) && <li ref={reveal} className="col-span-full scroll-my-2 rounded-lg bg-sage/30 px-3 py-2"><SpeciesNeeds id="necesidades" species={item.id} /></li>}
          </Fragment>
        )
      })}
    </ul>
  )
}

export function Library() {
  const { query, category } = useLibrary()
  const setCategory = (id: CategoryId | null) => useLibrary.setState({ category: id })
  const [trait, setTrait] = useState<PlantTrait | null>(null)

  const found = useMemo(() => {
    const shows = (id: CategoryId) => !category || category === id
    return {
      items: CATALOG.filter((i) => shows(i.category) && matches(query, ...searchText(i)) && (category !== 'plant' || !trait || (isSpecies(i.id) && traitsOf(i.id).includes(trait)))),
      containers: shows('container') ? KINDS.filter((k) => matches(query, CONTAINERS[k].name, CONTAINERS[k].description, 'recipiente')) : [],
      substrate: shows('substrate') && matches(query, 'sustratos capas relieve', ...Object.values(SUBSTRATES).map((s) => s.name)),
    }
  }, [query, category, trait])
  const empty = !found.items.length && !found.containers.length && !found.substrate

  return (
    <Panel side="left" title="Biblioteca"
      header={
        <div className="grid gap-2">
          <input type="search" value={query} onChange={(e) => useLibrary.setState({ query: e.target.value })} placeholder="Buscar" aria-label="Buscar en la biblioteca"
            className="h-9 w-full rounded-md border border-line bg-transparent px-3 placeholder:text-muted" />
          <div role="group" aria-label="Categoría" className={chips}>
            <button type="button" aria-pressed={!category} onClick={() => setCategory(null)} className={chip(!category)}>Todo</button>
            {CATEGORIES.map((c) => (
              <button key={c.id} type="button" aria-pressed={category === c.id} onClick={() => setCategory(c.id)} className={chip(category === c.id)}>{c.name}</button>
            ))}
          </div>
          {category === 'plant' && (
            <div role="group" aria-label="Necesidades" className={`${chips} border-t border-line pt-2`}>
              {TRAITS.map((t) => (
                <button key={t} type="button" aria-pressed={trait === t} onClick={() => setTrait(trait === t ? null : t)} className={chip(trait === t)}>{TRAIT_NAME[t]}</button>
              ))}
            </div>
          )}
        </div>
      }>
      {CATEGORIES.map(({ id, name }) => {
        if (id === 'container') return found.containers.length > 0 && <Section key={id} title={name}><Containers kinds={found.containers} /></Section>
        if (id === 'substrate') return found.substrate && <Section key={id} title={name}><Substrates /></Section>
        const items = found.items.filter((i) => i.category === id)
        return items.length > 0 && <Section key={id} title={name}>{id === 'plant' ? <Species items={items} /> : <Cards items={items} />}</Section>
      })}
      {empty && <p className="px-5 py-6 text-muted">Nada coincide con esa búsqueda.</p>}
    </Panel>
  )
}
