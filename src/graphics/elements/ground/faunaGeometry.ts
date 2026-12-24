import { BufferAttribute, type BufferGeometry } from 'three'
import { clamp01, lerp, smoothstep } from '@/core/math'
import type { FaunaId } from '@/domain/fauna'
import { MeshBuilder } from '../core/leafGeometry'

interface Body {
  segments: number
  /** Semianchura y altura máximas respecto al largo del cuerpo. */
  width: number
  height: number
  /** Cuánto sobresale el borde de cada placa. */
  plates: number
  legs: number
  legLength: number
  antennae: number
  profile: (s: number) => number
}

const BODIES: Record<FaunaId, Body> = {
  isopods: {
    segments: 11, width: 0.25, height: 0.17, plates: 0.13, legs: 7, legLength: 0.15, antennae: 0.3,
    profile: (s) => Math.pow(Math.sin(Math.PI * clamp01(lerp(0.06, 0.965, s))), 0.55) * lerp(1, 0.82, smoothstep(0.72, 1, 1 - s)),
  },
  springtails: {
    segments: 6, width: 0.115, height: 0.2, plates: 0.05, legs: 3, legLength: 0.13, antennae: 0.36,
    profile: (s) => Math.pow(Math.sin(Math.PI * clamp01(lerp(0.05, 0.95, s))), 0.6) * lerp(1.1, 0.72, s),
  },
}

const ROWS_PER_SEGMENT = 3
const COLS = 9

/**
 * Cuerpo de placas solapadas, patas y antenas, de largo 1 sobre +z con la cabeza delante. `aLimb` vale 0 en el cuerpo y
 * lleva la fase del paso en las patas; el sombreador las mueve según lo recorrido.
 */
export function faunaGeometry(id: FaunaId): BufferGeometry {
  const body = BODIES[id]
  const b = new MeshBuilder()
  const limb: number[] = []
  const rows = body.segments * ROWS_PER_SEGMENT + 1
  for (let r = 0; r < rows; r++) {
    const s = r / (rows - 1)
    const inPlate = (r % ROWS_PER_SEGMENT) / ROWS_PER_SEGMENT
    // La cola queda en z = −0,5: cada placa se ensancha hacia atrás y tapa el arranque de la siguiente.
    const w = body.profile(s) * (1 + body.plates * (0.5 - inPlate))
    for (let c = 0; c < COLS; c++) {
      const a = lerp(-1, 1, c / (COLS - 1)) * Math.PI * 0.54
      b.vertex(Math.sin(a) * body.width * w, Math.max(-0.01, Math.cos(a)) * body.height * w + 0.05, s - 0.5, c / (COLS - 1), s)
      limb.push(0)
    }
  }
  b.grid(0, rows, COLS)
  const strip = (from: readonly number[], elbow: readonly number[], to: readonly number[], thickness: number, phase: number) => {
    const start = b.positions.length / 3
    ;[from, elbow, to].forEach((q, i) => {
      const t = thickness * (1 - i * 0.35)
      b.vertex(q[0]!, q[1]! + t, q[2]! - t, 0, 0.5)
      b.vertex(q[0]!, q[1]! - t, q[2]! + t, 1, 0.5)
      limb.push(i === 0 ? 0 : phase, i === 0 ? 0 : phase)
    })
    b.grid(start, 3, 2)
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < body.legs; i++) {
      const s = lerp(0.28, 0.78, body.legs === 1 ? 0 : i / (body.legs - 1))
      const x = side * body.width * body.profile(s) * 0.8
      const splay = lerp(-0.5, 0.5, i / (body.legs - 1))
      // Las patas de un lado van a contrapié de las del otro.
      strip([x, 0.06, s - 0.5], [x + side * body.legLength * 0.7, 0.07, s - 0.5 + splay * body.legLength], [x + side * body.legLength, 0, s - 0.5 + splay * body.legLength * 1.5],
        0.009, 1 + i * 0.9 + (side > 0 ? Math.PI : 0))
    }
    strip([side * body.width * 0.3, 0.09, 0.46], [side * body.width * 0.75, 0.13, 0.46 + body.antennae * 0.5], [side * body.width * 1.25, 0.05, 0.46 + body.antennae], 0.008, 0)
  }
  const g = b.build()
  g.setAttribute('aLimb', new BufferAttribute(new Float32Array(limb), 1))
  return g
}
