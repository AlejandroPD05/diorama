import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, RGBAFormat, SRGBColorSpace, UnsignedByteType } from 'three'
import { bakeGround, type GroundPixels, SIZE } from './bakeGround'

export interface GroundTextures {
  /** rgb = albedo (sRGB), a = altura 0–1. */
  albedo: DataArrayTexture
  /** rg = normal tangente, b = rugosidad, a = oclusión. */
  surface: DataArrayTexture
}

function makeTexture(data: Uint8Array<ArrayBuffer>, srgb: boolean): DataArrayTexture {
  const t = new DataArrayTexture(data, SIZE, SIZE, 4)
  t.format = RGBAFormat
  t.type = UnsignedByteType
  t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace
  t.wrapS = t.wrapT = RepeatWrapping
  t.magFilter = LinearFilter
  t.minFilter = LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  t.needsUpdate = true
  return t
}

const createTextures = ({ albedo, surface }: GroundPixels): GroundTextures => ({ albedo: makeTexture(albedo, true), surface: makeTexture(surface, false) })

let pixels: GroundPixels | null = null

/** Plazo del worker. Pasado, se da por perdido. */
const BAKE_LIMIT_MS = 10_000

/** Hornea fuera del hilo principal. Si el worker falla o no responde, no pasa nada: se hornea al montar el terreno. */
export const prepareGroundTextures = () => new Promise<void>((resolve) => {
  let worker: Worker
  try {
    worker = new Worker(new URL('./bakeGround.worker.ts', import.meta.url), { type: 'module' })
  } catch {
    // Una política de seguridad estricta puede prohibir los workers.
    resolve()
    return
  }
  const finish = () => {
    clearTimeout(limit)
    worker.terminate()
    resolve()
  }
  const limit = setTimeout(finish, BAKE_LIMIT_MS)
  worker.onmessage = ({ data }: MessageEvent<GroundPixels>) => {
    pixels = data
    finish()
  }
  worker.onerror = finish
  worker.onmessageerror = finish
})

let shared: { textures: GroundTextures; users: number } | null = null

/** Las texturas se comparten entre terrenos; la memoria de GPU se libera con el último usuario. */
export const groundTextures = (): GroundTextures => (shared ??= { textures: createTextures(pixels ?? bakeGround()), users: 0 }).textures

export function retainGroundTextures(): () => void {
  groundTextures()
  const entry = shared!
  entry.users++
  return () => {
    if (--entry.users > 0) return
    entry.textures.albedo.dispose()
    entry.textures.surface.dispose()
  }
}
