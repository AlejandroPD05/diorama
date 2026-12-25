import { type PerspectiveCamera, Spherical, Vector3 } from 'three'
import { clamp } from '@/core/math'
import type { Place } from './ring'

/** Giro de más que se arriesga: si la mano cambia de idea, la vista adelantada no puede quedar lejos. */
const FARTHEST = 0.45
/** Peso de lo último: suaviza los saltos entre eventos del ratón. */
const FRESH = 0.35

/** Sigue el giro de la cámara y adivina dónde estará, para tener lista la imagen cuando llegue. */
export class OrbitForecast {
  private readonly seen = new Spherical()
  private at = -1
  private theta = 0
  private phi = 0

  /** Anota dónde está la cámara (ms). */
  watch(camera: PerspectiveCamera, target: Vector3, now: number): void {
    here.setFromVector3(offset.copy(camera.position).sub(target))
    const dt = now - this.at
    if (this.at >= 0 && dt > 0 && dt < 200) {
      const turn = Math.atan2(Math.sin(here.theta - this.seen.theta), Math.cos(here.theta - this.seen.theta))
      this.theta += (turn / dt - this.theta) * FRESH
      this.phi += ((here.phi - this.seen.phi) / dt - this.phi) * FRESH
    } else this.rest()
    this.seen.copy(here)
    this.at = now
  }

  rest(): void {
    this.theta = this.phi = 0
  }

  /** Coloca la cámara donde estará dentro de `lead` ms si sigue girando igual. */
  advance(camera: PerspectiveCamera, target: Vector3, lead: number): void {
    here.setFromVector3(offset.copy(camera.position).sub(target))
    here.theta += clamp(this.theta * lead, -FARTHEST, FARTHEST)
    here.phi = clamp(here.phi + clamp(this.phi * lead, -FARTHEST, FARTHEST), 0.12, Math.PI / 2 - 0.02)
    camera.position.setFromSpherical(here).add(target)
    camera.lookAt(target)
    camera.updateMatrixWorld()
  }
}

/** Lleva la cámara a ese azimut, a la misma altura y distancia. */
export function turnTo(camera: PerspectiveCamera, target: Vector3, theta: number): void {
  here.setFromVector3(offset.copy(camera.position).sub(target))
  here.theta = theta
  camera.position.setFromSpherical(here).add(target)
  camera.lookAt(target)
  camera.updateMatrixWorld()
}

/** Radio que abarca la cámara a la distancia de `target`. */
export function reachOf(camera: PerspectiveCamera, target: Vector3): number {
  return (camera.position.distanceTo(target) * Math.tan((camera.fov * Math.PI) / 360) * Math.min(1, camera.aspect)) / camera.zoom
}

/** Desde dónde mira la cámara. */
export function placeOf(camera: PerspectiveCamera, target: Vector3, minutes: number): Place {
  here.setFromVector3(offset.copy(camera.position).sub(target))
  return { theta: here.theta, phi: here.phi, distance: here.radius, aspect: camera.aspect, minutes }
}

const here = new Spherical()
const offset = new Vector3()
