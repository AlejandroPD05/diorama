import { clamp, smoothstep } from '@/core/math'
import { minRelief, reliefAt, sculptTerrain } from './terrain'
import type { DioramaDesign, DioramaElement, PondBed, Terrain, WaterElement } from './types'

/** Alcance de lo que se excava alrededor de una charca, respecto a su radio. */
const REACH = 1.35
const fullDepth = (pond: WaterElement) => 0.1 + 0.32 * pond.scale
const isPond = (e: DioramaElement): e is WaterElement => e.category === 'water'

/** Punto más bajo de la orilla. */
function rimAround(terrain: Terrain, pond: WaterElement): number {
  let rim = Infinity
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2
    rim = Math.min(rim, reliefAt(terrain, pond.x + Math.cos(a) * pond.scale, pond.z + Math.sin(a) * pond.scale))
  }
  return rim
}

/** Lo que hay entre un terreno y otro más bajo, celda a celda. */
function difference(high: Terrain, low: Terrain): PondBed {
  const bed: PondBed = {}
  high.heights.forEach((h, i) => {
    if (h > low.heights[i]!) bed[i] = h - low.heights[i]!
  })
  return bed
}

/** Las charcas de proyectos antiguos no dicen qué se excavó: se supone un vaso que llega hasta la orilla. */
function bedOf(terrain: Terrain, pond: WaterElement): PondBed {
  if (pond.dug) return pond.dug
  // Al excavar también baja algo la orilla: lo que se mide entre ella y el centro es solo una parte.
  const depth = clamp((rimAround(terrain, pond) - reliefAt(terrain, pond.x, pond.z)) / smoothstep(0, REACH, 1), 0, fullDepth(pond))
  return depth > 0 ? difference(sculptTerrain(terrain, pond.x, pond.z, pond.scale * REACH, depth, -Infinity, Infinity), terrain) : {}
}

/** Excava el vaso de una charca hasta que tenga hondura suficiente y apunta en ella lo excavado. Si ya la tiene, no toca nada. */
export function digPond(design: DioramaDesign, id: string): DioramaDesign {
  const { terrain } = design
  const pond = design.elements.find((e) => e.id === id)
  if (!pond || !isPond(pond)) return design
  const rim = rimAround(terrain, pond)
  const depth = rim - reliefAt(terrain, pond.x, pond.z)
  // Con poco sustrato no se puede ahondar más: insistir solo rebajaría la orilla.
  const wanted = Math.max(0, Math.min(fullDepth(pond), rim - minRelief(design)))
  if (depth >= wanted * 0.8) return design
  const deeper = sculptTerrain(terrain, pond.x, pond.z, pond.scale * REACH, depth - wanted, minRelief(design), Infinity)
  const dug = { ...bedOf(terrain, pond) }
  for (const [i, h] of Object.entries(difference(terrain, deeper))) dug[i] = (dug[i] ?? 0) + h
  return { ...design, terrain: deeper, elements: design.elements.map((e) => (e === pond ? { ...pond, dug } : e)) }
}

/** Terreno sin el vaso de ninguna charca. */
export function fillPonds(design: DioramaDesign): Terrain {
  return design.elements.reduce((t, e) => (isPond(e) ? fill(t, bedOf(t, e)) : t), design.terrain)
}

function fill(terrain: Terrain, bed: PondBed): Terrain {
  const heights = terrain.heights.slice()
  for (const [i, h] of Object.entries(bed)) heights[Number(i)]! += h
  return { ...terrain, heights }
}

/** Quita una charca y rellena su vaso. Si con ello la de al lado pierde hondura, se vuelve a ahondar; las demás no se tocan. */
export function removePond(design: DioramaDesign, id: string): DioramaDesign {
  const pond = design.elements.find((e) => e.id === id)
  if (!pond || !isPond(pond)) return design
  const terrain = fill(design.terrain, bedOf(design.terrain, pond))
  const depth = (t: Terrain, e: DioramaElement) => reliefAt(t, e.x, e.z)
  let next: DioramaDesign = { ...design, terrain, elements: design.elements.filter((e) => e !== pond) }
  for (const e of next.elements) if (isPond(e) && depth(terrain, e) !== depth(design.terrain, e)) next = digPond(next, e.id)
  return next
}

/** Lo que se sube a mano dentro de un vaso ya está relleno: se descuenta, o al quitar la charca quedaría un montículo. */
export function noteRaised(elements: readonly DioramaElement[], before: Terrain, after: Terrain): DioramaElement[] {
  const raised = difference(after, before)
  return elements.map((e) => {
    if (!isPond(e) || !e.dug || !Object.keys(raised).some((i) => e.dug![i])) return e
    const dug = { ...e.dug }
    for (const i of Object.keys(raised)) {
      const part = Math.min(dug[i] ?? 0, raised[i]!)
      if (part === 0) continue
      raised[i]! -= part
      if (part === dug[i]) delete dug[i]
      else dug[i]! -= part
    }
    return { ...e, dug }
  })
}
