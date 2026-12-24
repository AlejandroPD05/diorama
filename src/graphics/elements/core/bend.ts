import { BEND_STEPS } from './glsl'

/** Punto del eje deformado a la distancia s (0–1): adelante (z) y arriba (y), con el ángulo local. */
export interface BendPoint {
  z: number
  y: number
  angle: number
}

/** Réplica en CPU de floraDeform para el eje central. `out` evita asignaciones por hoja. */
export function bendAt(arch: number, curl: number, s: number, out: BendPoint): BendPoint {
  const ds = s / BEND_STEPS
  let z = 0
  let y = 0
  for (let i = 0; i < BEND_STEPS; i++) {
    const t = ds * (i + 0.5)
    const th = arch * t + curl * t * t * t
    z += ds * Math.cos(th)
    y -= ds * Math.sin(th)
  }
  out.z = z
  out.y = y
  out.angle = arch * s + curl * s * s * s
  return out
}
