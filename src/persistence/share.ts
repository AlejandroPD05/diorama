import { FAUNA_IDS, type FaunaId } from '@/domain/fauna'
import { type DioramaDesign, isPlant } from '@/domain/types'
import type { EcoState } from '@/ecology'
import { MAX_FAUNA, type Mode, readSharedDesign, PROJECT_MODES } from './project'

/** Lo que viaja en un enlace: el terrario y el tamaño de sus habitantes, no su historia. */
export interface SharedTerrarium {
  name: string
  mode: Mode
  design: DioramaDesign
  plantSize: number
  /** Tamaño de cada planta viva, por su id. */
  sizes: Record<string, number>
  fauna: Record<FaunaId, number>
}

export const SHARE_KEY = '#terrario='
const VERSION = 1
/** Un terrario lleno ocupa unos 6 kB. Muy por encima de esto no lo ha hecho DIORAMA. */
const MAX_LINK = 200_000
const MAX_UNPACKED = 4_000_000
/** Una décima de milímetro: por debajo no se ve ni cambia el ecosistema. */
const PRECISION = 1000
// Sumar cero convierte el −0 en 0, que es lo que sobrevive al viaje.
const round = (v: number) => Math.round(v * PRECISION) / PRECISION + 0

async function pipe(bytes: Uint8Array<ArrayBuffer>, transform: ReadableWritablePair<Uint8Array, BufferSource>, limit = Infinity): Promise<Uint8Array<ArrayBuffer>> {
  const reader = new Blob([bytes]).stream().pipeThrough(transform).getReader()
  const parts: Uint8Array[] = []
  let size = 0
  for (let next = await reader.read(); !next.done; next = await reader.read()) {
    size += next.value.length
    if (size > limit) {
      await reader.cancel()
      throw new Error('demasiado grande')
    }
    parts.push(next.value)
  }
  const all = new Uint8Array(size)
  let at = 0
  for (const p of parts) {
    all.set(p, at)
    at += p.length
  }
  return all
}

const toText = (bytes: Uint8Array) => {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
const toBytes = (text: string) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

export function shareable(name: string, mode: Mode, design: DioramaDesign, plantSize: number, eco: EcoState): SharedTerrarium {
  const plants = Object.values(eco.plants).filter((p) => p.alive)
  const { cells } = eco
  const count = (id: FaunaId) => Math.round(cells[id].reduce((a, b) => a + b, 0))
  return {
    name, mode, plantSize, sizes: Object.fromEntries(plants.map((p) => [p.id, round(p.size)])), fauna: Object.fromEntries(FAUNA_IDS.map((id) => [id, count(id)])) as Record<FaunaId, number>,
    design: {
      ...design,
      terrain: { ...design.terrain, heights: design.terrain.heights.map(round) },
      elements: design.elements.map((e) => ({ ...e, x: round(e.x), z: round(e.z), yOffset: round(e.yOffset), scale: round(e.scale), rotation: e.rotation.map(round) as [number, number, number], ...(e.category === 'water' && e.dug !== undefined ? { dug: Object.fromEntries(Object.entries(e.dug).map(([i, h]) => [i, round(h)])) } : {}) })),
      // Las lecturas son anotaciones de quien lo comparte; el ajuste sí cambia cómo se comporta el terrario.
      ...(design.calibration ? { calibration: { readings: [], fit: design.calibration.fit } } : {}),
    },
  }
}

export async function packTerrarium(shared: SharedTerrarium): Promise<string> {
  const { design } = shared
  // El relieve es suave: guardar solo lo que cambia de un punto al siguiente lo deja en la cuarta parte.
  let last = 0
  const heights = design.terrain.heights.map((h) => {
    const v = Math.round(h * PRECISION)
    const step = v - last
    last = v
    return step
  })
  const json = JSON.stringify({ v: VERSION, ...shared, design: { ...design, terrain: { ...design.terrain, heights } } })
  return SHARE_KEY + toText(await pipe(new TextEncoder().encode(json), new CompressionStream('deflate-raw')))
}

/** Lanza si el enlace está cortado, manipulado o no es de DIORAMA. */
export async function unpackTerrarium(hash: string): Promise<SharedTerrarium> {
  if (!hash.startsWith(SHARE_KEY) || hash.length > MAX_LINK) throw new Error('no es un enlace de DIORAMA')
  const json = new TextDecoder('utf-8', { fatal: true }).decode(await pipe(toBytes(hash.slice(SHARE_KEY.length)), new DecompressionStream('deflate-raw'), MAX_UNPACKED))
  // La forma se comprueba campo a campo a continuación.
  const raw = JSON.parse(json) as Partial<Record<keyof SharedTerrarium | 'v', unknown>>
  if (raw.v !== VERSION) throw new Error('versión desconocida')
  const design = raw.design as { terrain?: { heights?: unknown } } | undefined
  if (!design?.terrain || !Array.isArray(design.terrain.heights)) throw new Error('sin terreno')
  let level = 0
  const heights = design.terrain.heights.map((step) => (level += Number(step)) / PRECISION)
  const clean = readSharedDesign({ ...design, terrain: { ...design.terrain, heights } })
  const share = (v: unknown, fallback: number) => (typeof v === 'number' && v >= 0.05 && v <= 1 ? v : fallback)
  const plantSize = share(raw.plantSize, 0.3)
  const sizes = (raw.sizes ?? {}) as Record<string, unknown>
  const fauna = (raw.fauna ?? {}) as Partial<Record<FaunaId, unknown>>
  return {
    name: typeof raw.name === 'string' ? raw.name : '', mode: PROJECT_MODES.find((m) => m === raw.mode) ?? 'ecosystem', design: clean, plantSize,
    sizes: Object.fromEntries(clean.elements.filter((e) => isPlant(e)).map((e) => [e.id, share(Object.hasOwn(sizes, e.id) ? sizes[e.id] : undefined, plantSize)])),
    fauna: Object.fromEntries(FAUNA_IDS.map((id) => {
      const n = fauna[id]
      return [id, typeof n === 'number' && n >= 0 && n <= MAX_FAUNA ? n : 0]
    })) as Record<FaunaId, number>,
  }
}
