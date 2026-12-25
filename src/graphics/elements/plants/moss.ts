import { Vector3 } from 'three'
import { clamp01, lerp, smoothstep, valueNoise2 } from '@/core/math'
import { mossThinning } from '@/graphics/shared/detail'
import { isInside } from '@/domain/containers'
import { chance, emitFree } from '../core/emit'
import { GOLDEN, type PlantBuilder } from './context'
import { MossMatWriter } from './mossMat'

/** Separación entre mechones (dm). La densidad es constante: crecer añade mechones en el borde. */
const SPACING = 0.0086
const MAX_TUFTS = 4200
const p = new Vector3()
const dir = new Vector3()
const up = new Vector3()

/** Alfombra: cojines irregulares de altura variable sobre el relieve, con borde deshilachado. */
export const buildMoss: PlantBuilder = (c) => {
  const { seed } = c.el
  const { h, origin, vigor } = c
  const R = c.radius
  const s1 = seed % 100003
  const dry = 1 - smoothstep(0.12, 0.62, c.v.hydration)
  /** Radio del borde en cada dirección: lóbulos amplios más dentado fino. */
  const edgeAt = (x: number, z: number, r: number) => {
    const nx = r > 1e-5 ? x / r : 1, nz = r > 1e-5 ? z / r : 0
    return R * clamp01(0.84 + 0.2 * valueNoise2(nx * 1.6 + 9, nz * 1.6 - 4, s1) + 0.1 * valueNoise2(nx * 5, nz * 5, s1 + 5))
  }
  const cushion = c.height * lerp(1, 0.72, dry) * (1 - vigor.collapse * 0.45)
  /** Altura del cojín: montículos redondeados separados por surcos. */
  const lumps = (x: number, z: number) => {
    const a = valueNoise2(x * 6.2, z * 6.2, s1 + 11)
    const b = valueNoise2(x * 13, z * 13, s1 + 13)
    // |ruido| deja surcos en V entre almohadillas de cima redonda, como en los cojines reales.
    return clamp01(0.1 + 0.95 * Math.sqrt(Math.min(1, Math.abs(a) * 1.7)) * (0.72 + 0.28 * b))
  }
  /** El cojín no escala paredes: bajo la piedra sigue por el terreno, oculto dentro de ella. */
  const seat = (x: number, z: number) => {
    const g = h.ground(x, z) + c.el.yOffset
    const s = h.surface(x, z)
    return s - g > 0.04 ? g : s
  }
  const { rings, sectors } = MossMatWriter
  c.mat.used = true
  const y0 = seat(origin.x, origin.z)
  c.mat.set(0, origin.x, y0 + cushion * 0.8 * lumps(origin.x, origin.z), origin.z, vigor.yellow, vigor.brown, 0.8)
  for (let r = 0; r < rings; r++) {
    const t = Math.pow((r + 1) / rings, 0.85)
    for (let s = 0; s < sectors; s++) {
      const a = (s / sectors) * Math.PI * 2
      const dx = Math.cos(a), dz = Math.sin(a)
      const edge = edgeAt(dx, dz, 1)
      let x = origin.x + dx * edge * t
      let z = origin.z + dz * edge * t
      const y = seat(x, z)
      for (let k = 0; k < 6 && !isInside(h.kind, x, Math.max(0, y), z, 0.03); k++) {
        x = lerp(x, 0, 0.06)
        z = lerp(z, 0, 0.06)
      }
      const l = lumps(x, z)
      const fall = 1 - smoothstep(0.72, 1, t)
      const lift = h.wet(x, z) ? -0.03 : cushion * 0.8 * l * fall - (r === rings - 1 ? 0.03 : 0.004)
      c.mat.set(1 + r * sectors + s, x, seat(x, z) + lift, z, vigor.yellow, vigor.brown, 0.35 + 0.65 * l)
    }
  }
  const thin = mossThinning()
  const count = Math.min(MAX_TUFTS, Math.ceil((R / SPACING) ** 2)) / thin.every
  const spacing = Math.max(SPACING, R / Math.sqrt(count))
  const frondLength = thin.size * lerp(0.036, 0.056, Math.min(1, c.el.scale)) * lerp(0.7, 1, clamp01(c.v.size * 1.6)) * lerp(1, 0.74, dry)
  for (let i = 0; i < count; i++) {
    const j1 = chance(seed, i, 1), j2 = chance(seed, i, 2)
    const r = spacing * Math.sqrt(i + 0.5) + (j1 - 0.5) * spacing * 1.6
    const a = i * GOLDEN + ((j2 - 0.5) * spacing * 1.6) / Math.max(r, spacing)
    const dx = Math.cos(a) * r, dz = Math.sin(a) * r
    const edge = edgeAt(dx, dz, Math.abs(r))
    const inner = edge - r
    if (inner < 0) continue
    const x = origin.x + dx, z = origin.z + dz
    // Clapas: el musgo enfermo se abre en calvas.
    if (chance(seed, i, 6) < vigor.loss * 0.7) continue
    const y = h.surface(x, z)
    if (!isInside(h.kind, x, y, z, 0.035) || h.wet(x, z)) continue
    const slope = 0.03
    const tx = h.surface(x - slope, z) - h.surface(x + slope, z), tz = h.surface(x, z - slope) - h.surface(x, z + slope)
    // Junto a una pared de piedra no hay asiento para un mechón.
    if (Math.abs(tx) > 0.075 || Math.abs(tz) > 0.075) continue
    const l = lumps(x, z)
    const border = smoothstep(0, 0.1, inner)
    const j3 = chance(seed, i, 3), j4 = chance(seed, i, 4)
    p.set(x, y + cushion * 0.8 * l * border - 0.006, z)
    const e = 0.02
    // Los mechones se abren desde las cimas de los montículos hacia los surcos y, en el borde, hacia fuera.
    const gx = lumps(x - e, z) - lumps(x + e, z), gz = lumps(x, z - e) - lumps(x, z + e)
    dir.set(
      gx * 1.6 + (tx / (2 * slope)) * 0.6 + (j3 - 0.5) * 0.9 + (dx / Math.max(r, 0.02)) * (1 - border) * 0.9, 1,
      gz * 1.6 + (tz / (2 * slope)) * 0.6 + (j4 - 0.5) * 0.9 + (dz / Math.max(r, 0.02)) * (1 - border) * 0.9,
    ).normalize()
    const spin = j2 * Math.PI * 2
    up.set(Math.cos(spin), 0, Math.sin(spin))
    const tall = frondLength * lerp(0.62, 1.12, j4) * lerp(0.55, 1, border)
    const wide = tall * lerp(1.05, 0.72, dry)
    const speckle = chance(seed, i, 7)
    emitFree(c.leaves, p, dir, up, wide, tall, tall, [0.2 + j3 * 0.5 + dry * 0.7, dry * 0.9, 0, j1],
      [clamp01(vigor.yellow * 1.25 - speckle * 0.25 * (1 - vigor.yellow) + dry * 0.25), clamp01(vigor.brown * 1.3 - speckle * 0.3 * (1 - vigor.brown)), clamp01((1 - border) * 0.35 + (l - 0.5) * 0.55 + 0.08), lerp(0.18, 1.08, smoothstep(0.15, 0.85, l))],
      y, 0)
  }
}
