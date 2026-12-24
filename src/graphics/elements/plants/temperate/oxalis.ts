import { Vector3 } from 'three'
import { clamp01, lerp, smoothstep } from '@/core/math'
import { chance, emitLeaf, emitStem } from '../../core/emit'
import type { PlantContext } from '../context'
import { GOLDEN, leafTone, UP, type LeafTone, type PlantBuilder } from '../context'
import { tintStem } from './finish'
import { PETAL_PHASE } from './oxalisShape'

const LEAVES = 58
const FLOWERS = 5
/** Irracional ajeno al ángulo áureo: con el mismo, radio y rumbo irían a la par y la mata saldría en espiral. */
const SPREAD = 0.75488
const base = new Vector3()
const target = new Vector3()
const dir = new Vector3()
const side = new Vector3()
const normal = new Vector3()
const lp = new Vector3()
const ld = new Vector3()
const lu = new Vector3()
const across = new Vector3()
const tone: LeafTone = { yellow: 0, brown: 0, fallen: false }

interface Stalk {
  arch: number
  r0: number
  phase: number
  yellow: number
  brown: number
  red: number
}

/** Tallito en arco de `base` a `target`. Deja en `base` el extremo y en `dir` la tangente. */
function stalk(c: PlantContext, s: Stalk): void {
  target.sub(base)
  const chord = target.length()
  if (chord < 1e-3) return
  side.set(target.x, 0, target.z)
  if (side.lengthSq() < 1e-8) side.set(1, 0, 0)
  side.normalize()
  // En un arco de ángulo a, la cuerda forma a/2 con la tangente inicial.
  const half = s.arch / 2
  const e = Math.asin(target.y / chord) + half
  dir.copy(side).multiplyScalar(Math.cos(e)).addScaledVector(UP, Math.sin(e))
  normal.copy(side).multiplyScalar(-Math.sin(e)).addScaledVector(UP, Math.cos(e))
  emitStem(c.stems, {
    p: base, dir, up: normal, length: (chord * half) / Math.sin(half), arch: s.arch, r0: s.r0, r1: s.r0 * 0.62, phase: s.phase, yellow: s.yellow, brown: s.brown,
    woody: 0, light: 0.9, baseY: c.origin.y, sway: 0.6,
  })
  tintStem(c.stems, s.red * (1 - s.brown), lerp(0.9, 1.7, s.red))
}

/** Acederilla: cúpula baja de tréboles sobre pecíolos finísimos y rojizos que salen de un rizoma rastrero. */
export const buildOxalis: PlantBuilder = (c) => {
  const { seed, scale } = c.el
  const { wilt, collapse } = c.vigor
  const size = c.v.size
  const leaflet = 0.093 * scale * lerp(0.42, 1, size)
  const crown = Math.max(0.02, c.radius - leaflet * 0.8)
  for (let i = 0; i < LEAVES; i++) {
    const birth = 0.94 * (i / LEAVES) - 0.14
    const g = smoothstep(0, 1, (size - birth) / 0.2)
    if (g <= 0.02) break
    const age = clamp01((size - birth) / 0.8)
    leafTone(c, i, age, tone)
    if (tone.fallen) continue
    const r = chance(seed, i, 1), r2 = chance(seed, i, 2), r3 = chance(seed, i, 3)
    const yaw = i * GOLDEN + r * 0.5
    // Reparto uniforme en planta: cada hoja conserva su fracción del radio mientras la mata se ensancha.
    const radial = Math.sqrt((i * SPREAD + 0.3) % 1)
    side.set(Math.cos(yaw), 0, Math.sin(yaw))
    c.toWorld(side)
    base.copy(side).multiplyScalar(crown * radial * 0.34).add(c.origin)
    base.y = c.h.ground(base.x, base.z) - 0.01
    const out = crown * radial * lerp(0.45, 1, g) * (1 + collapse * 0.1)
    target.copy(c.origin).addScaledVector(side, out)
    const dome = lerp(0.96, 0.42, radial * radial) * lerp(0.74, 1, r2)
    const top = (c.height * 0.9 - leaflet * 0.12) * dome * lerp(0.3, 1, g) * (1 - wilt * 0.3) * (1 - collapse * 0.72)
    target.y = Math.max(c.origin.y, c.h.ground(target.x, target.z)) + Math.max(0.018, top)
    stalk(c, { arch: 0.35 + radial * 0.5 + wilt * 0.7, r0: 0.0042 * scale * lerp(0.7, 1, g), phase: r, yellow: tone.yellow * 0.6, brown: tone.brown, red: lerp(0.75, 1.12, r3) })
    // Con sed, los tres folíolos se pliegan como una tienda y cuelgan pegados al pecíolo; los brotes nacen igual.
    const open = smoothstep(0.25, 0.85, g)
    const droop = Math.max(1 - open, wilt * lerp(0.75, 1, r2))
    const spin = yaw + r3 * 2.1
    lu.copy(UP).addScaledVector(side, 0.12 + radial * 0.22)
    lu.x += (r - 0.5) * 0.36
    lu.z += (r2 - 0.5) * 0.36
    lu.normalize()
    side.set(Math.cos(spin), 0, Math.sin(spin))
    side.addScaledVector(lu, -side.dot(lu)).normalize()
    across.crossVectors(lu, side)
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2
      const q = chance(seed, i * 3 + k, 4)
      ld.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(across, Math.sin(a))
      const pitch = lerp(-0.05, 0.16, q) - droop * 1.32
      normal.copy(ld)
      ld.multiplyScalar(Math.cos(pitch)).addScaledVector(lu, Math.sin(pitch))
      // El haz mira hacia arriba y, cuando el folíolo cuelga, hacia fuera.
      normal.multiplyScalar(-Math.sin(pitch)).addScaledVector(lu, Math.cos(pitch))
      lp.copy(base).addScaledVector(ld, 0.003 * scale)
      emitLeaf(c.leaves, c.h, {
        p: lp, dir: ld, up: normal, length: leaflet * lerp(0.3, 1, g) * lerp(0.78, 1.08, r2) * lerp(0.94, 1.04, q),
        width: lerp(1.04, 1.16, q) * (1 - tone.brown * 0.3), arch: 0.1 + q * 0.28 + tone.brown * 0.5, curl: tone.brown * 0.8,
        fold: lerp(0.04, 0.24, r) + droop * 0.85, phase: r * 0.75 + q * 0.25, yellow: tone.yellow, brown: tone.brown,
        young: clamp01((1 - g) * 0.8 + (1 - age) * 0.35 + r3 * 0.25), light: lerp(0.42, 1, smoothstep(0.35, 0.95, dome)) * lerp(0.86, 1.06, r), baseY: c.origin.y, sway: 0.5,
      })
    }
  }
  buildFlowers(c, leaflet, crown)
}

/** Flores: solo en matas grandes y sanas. Abren al crecer y se cierran y ocultan si falta agua o salud. */
function buildFlowers(c: PlantContext, leaflet: number, crown: number): void {
  const { seed, scale } = c.el
  const mood = smoothstep(0.62, 0.9, c.v.health) * (1 - smoothstep(0.15, 0.5, c.vigor.wilt)) * (1 - c.v.dead)
  for (let i = 0; i < FLOWERS; i++) {
    const birth = 0.68 + i * 0.045
    const g = smoothstep(birth, birth + 0.14, c.v.size) * mood
    if (g <= 0.03) continue
    const r = chance(seed, i, 60), r2 = chance(seed, i, 61), r3 = chance(seed, i, 62)
    const yaw = i * GOLDEN + r * 0.8 + 0.6
    const radial = lerp(0.25, 0.78, (i * SPREAD + r2 * 0.2) % 1)
    side.set(Math.cos(yaw), 0, Math.sin(yaw))
    c.toWorld(side)
    base.copy(side).multiplyScalar(crown * radial * 0.3).add(c.origin)
    base.y = c.h.ground(base.x, base.z) - 0.01
    const petal = leaflet * lerp(0.86, 1, r3) * lerp(0.35, 1, g)
    target.copy(c.origin).addScaledVector(side, crown * radial)
    target.y = c.origin.y + (c.height - petal * 0.7) * lerp(0.84, 1, r) * lerp(0.35, 1, g)
    stalk(c, { arch: 0.5 + r2 * 0.4, r0: 0.0038 * scale, phase: r, yellow: 0, brown: 0, red: 0.95 })
    // La corola asiente hacia fuera: el eje sigue el pedúnculo a medio camino de la vertical.
    lu.copy(UP).multiplyScalar(0.9).addScaledVector(side, 0.35 + r3 * 0.4)
    lu.x += (r2 - 0.5) * 0.4
    lu.normalize()
    across.set(lu.y, -lu.x, 0).normalize()
    normal.crossVectors(lu, across)
    const spread = lerp(1.35, 0.78, g) + (r - 0.5) * 0.2
    for (let ring = 0; ring < 2; ring++) {
      for (let k = 0; k < 5; k++) {
        const sepal = ring === 1
        const a = ((k + (sepal ? 0.5 : 0)) / 5) * Math.PI * 2
        const e = sepal ? spread - 0.12 : spread
        side.copy(across).multiplyScalar(Math.cos(a)).addScaledVector(normal, Math.sin(a))
        ld.copy(side).multiplyScalar(Math.cos(e)).addScaledVector(lu, Math.sin(e))
        const face = target.copy(side).multiplyScalar(-Math.sin(e)).addScaledVector(lu, Math.cos(e))
        lp.copy(base)
        emitLeaf(c.leaves, c.h, {
          p: lp, dir: ld, up: face, length: petal * (sepal ? 0.36 : 1), width: sepal ? 0.42 : 0.72, arch: sepal ? 0.1 : 0.62, curl: 0,
          fold: sepal ? -0.2 : -0.2, phase: sepal ? r : PETAL_PHASE + k * 0.1, yellow: 0, brown: 0, young: 0.6, light: 1, baseY: c.origin.y, sway: 0.5,
        })
      }
    }
    // Haz de estambres.
    for (let k = 0; k < 3; k++) {
      lp.copy(base)
      ld.copy(lu).addScaledVector(across, Math.cos(k * 2.1) * 0.25).addScaledVector(normal, Math.sin(k * 2.1) * 0.25).normalize()
      emitStem(c.stems, { p: lp, dir: ld, up: across, length: petal * 0.34, arch: 0.1, r0: 0.0016 * scale, r1: 0.0034 * scale, phase: r, yellow: 1, brown: 0, woody: 0, light: 1, baseY: c.origin.y, sway: 0.5 })
      tintStem(c.stems, 0, 2.8)
    }
  }
}
