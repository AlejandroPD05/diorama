import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { overflows, windowOf } from '../../src/graphics/pace/reprojection'

const LIMITS = { closest: 0.5, farthest: 1.7, missing: 0.5 }

/** Cámara a `distance` del origen, mirando hacia él y desplazada `side`. */
function view(distance: number, side = 0) {
  const camera = new PerspectiveCamera(40, 2, 0.1, 100)
  camera.position.set(side, 0, distance)
  camera.updateMatrixWorld()
  const at = (x: number, y: number) => new Vector3(x, y, 0).project(camera)
  return { a: at(0, 0), b: at(1, 1), at }
}

/** Punto de la imagen guardada que se enseña en cada sitio de la pantalla. */
const sample = (w: NonNullable<ReturnType<typeof windowOf>>, p: Vector3) => [((p.x + 1) / 2) * w.scaleX + w.x, ((p.y + 1) / 2) * w.scaleY + w.y]

describe('recolocar la imagen guardada', () => {
  it('sin mover la cámara enseña la imagen entera', () => {
    const w = windowOf(view(10), view(10), LIMITS)!
    expect([w.scaleX, w.scaleY, w.x, w.y].map((n) => +n.toFixed(6))).toEqual([1, 1, 0, 0])
  })

  it.each([['acercar', 7, 0], ['alejar', 14, 0], ['desplazar', 10, 1.2], ['acercar y desplazar', 8, -0.7]])('al %s cada punto del plano central queda en su sitio', (_, distance, side) => {
    const before = view(10)
    const now = view(distance, side)
    const w = windowOf(before, now, LIMITS)!
    for (const [x, y] of [[0, 0], [1.3, -0.4], [-2, 0.9]] as const) {
      const from = before.at(x, y)
      const [u, v] = sample(w, now.at(x, y))
      expect(u).toBeCloseTo((from.x + 1) / 2, 6)
      expect(v).toBeCloseTo((from.y + 1) / 2, 6)
    }
  })

  it('distingue si falta imagen por los bordes', () => {
    expect(overflows(windowOf(view(10), view(7), LIMITS)!)).toBe(false)
    expect(overflows(windowOf(view(10), view(12), LIMITS)!)).toBe(true)
  })

  it('renuncia si la vista está demasiado lejos de la guardada', () => {
    expect(windowOf(view(10), view(4), LIMITS)).toBeNull()
    expect(windowOf(view(10), view(20), LIMITS)).toBeNull()
    expect(windowOf(view(10), view(10, 9), LIMITS)).toBeNull()
  })
})
