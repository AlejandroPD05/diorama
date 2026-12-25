import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { type Camera, Matrix4, type PerspectiveCamera, type Vector3, type WebGLRenderer } from 'three'
import { useEditor } from '@/state/editor'
import { getEco, useStudio } from '@/state/studio'
import { LightImage } from './LightImage'
import { pace } from './signal'

/** Mientras algo se mueve, imagen basta y rápida; al parar, una definida. */
const DRAFT_RATIO = { min: 0.4, start: 0.55, max: 1 }
const DRAFT_BUDGET_MS = 90
const FINE_RATIO = 1
/** Quietud que se espera antes de definir la imagen (ms). */
const REST = 180
/** Al acercar o desplazar la imagen ya se ve definida: se deja terminar el gesto, que con la rueda va a saltos. */
const REST_FOLLOWING = 350
/** Lo que duran las animaciones tras un cambio: la tapa, el paso de claro a oscuro, la tierra que se moja (ms). */
const LIVELY = 1200
/** Con la simulación en marcha, la imagen quieta se renueva como mucho cada tanto, y nunca más de una décima parte del tiempo. */
const RENEW = 2500
const RENEW_SHARE = 10
const DRAFT_SHADOW_EVERY = 400

/** Ha terminado de dibujarse lo último que se pidió: sin esperarlo, los fotogramas se acumulan y la cámara responde tarde. */
class Turn {
  private fence: WebGLSync | null = null
  private began = 0
  private readonly c: WebGL2RenderingContext

  constructor(gl: WebGLRenderer) {
    this.c = gl.getContext() as WebGL2RenderingContext
  }

  begin(now: number): void {
    this.began = now
  }

  end(): void {
    this.fence = this.c.fenceSync(this.c.SYNC_GPU_COMMANDS_COMPLETE, 0)
    this.c.flush()
  }

  /** Milisegundos que costó, una sola vez; `null` si no hay nada que esperar y `'busy'` si aún dibuja. */
  poll(now: number): number | null | 'busy' {
    if (!this.fence) return null
    if (!this.c.isContextLost() && this.c.getSyncParameter(this.fence, this.c.SYNC_STATUS) !== this.c.SIGNALED) return 'busy'
    this.c.deleteSync(this.fence)
    this.fence = null
    return now - this.began
  }
}

const view = new Matrix4()

/** Vista que se dibujó por última vez. */
function hasMoved(seen: Matrix4, camera: Camera): boolean {
  camera.updateMatrixWorld()
  view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  if (view.elements.every((v, i) => Math.abs(v - seen.elements[i]!) < 1e-5)) return false
  seen.copy(view)
  return true
}

/**
 * Ritmo sin tarjeta gráfica. Dibuja solo cuando hay algo nuevo que ver. Tiene prioridad positiva: React Three
 * Fiber deja entonces de dibujar por su cuenta, pero la escena se sigue actualizando.
 */
export function LightPace() {
  const get = useThree((s) => s.get)
  const state = useRef({ turn: null as Turn | null, image: null as LightImage | null, following: false, seen: new Matrix4(), lively: 0, pressed: false, movedAt: 0, drawnAt: 0, shadowAt: 0, minutes: -1, fine: false, drew: 'draft' as 'draft' | 'fine' | 'moved', fineCost: 0, ratio: DRAFT_RATIO.start })

  useEffect(() => {
    const s = state.current
    const { gl } = get()
    s.turn = new Turn(gl)
    const image = new LightImage(gl)
    s.image = image
    gl.shadowMap.autoUpdate = false
    const wake = (ms: number) => {
      s.lively = Math.max(s.lively, performance.now() + ms)
      // Aunque el plazo venza mientras se dibuja, lo que hay en pantalla ya no vale.
      s.fine = false
    }
    wake(LIVELY)
    // Con el botón pulsado el gesto sigue, aunque la mano se pare: definir la imagen a medias lo interrumpiría.
    const press = () => {
      s.pressed = true
    }
    const release = () => {
      s.pressed = false
    }
    // El anillo del pincel sigue al puntero sin pasar por el estado del editor.
    const point = () => {
      if (useEditor.getState().tool.kind === 'sculpt') wake(REST)
    }
    const releases = ['pointerup', 'pointercancel', 'blur'] as const
    gl.domElement.addEventListener('pointerdown', press)
    gl.domElement.addEventListener('pointermove', point)
    // Tras reiniciarse la gráfica, las imágenes guardadas están vacías.
    const restored = () => {
      image.forget()
      wake(REST)
    }
    gl.domElement.addEventListener('webglcontextrestored', restored)
    for (const type of releases) window.addEventListener(type, release)
    const stop = [
      useStudio.subscribe((a, b) => {
        // `changes` recoge también la hora de la luz, el modo y las acciones; el ritmo y el nombre no se ven en la escena.
        const changed = a.changes !== b.changes && a.paused === b.paused && a.speed === b.speed && a.projectName === b.projectName
        if (changed || a.design !== b.design || a.theme !== b.theme || a.observing !== b.observing || a.epoch !== b.epoch) wake(LIVELY)
      }),
      useEditor.subscribe((a, b) => {
        if (a.pour !== b.pour) wake(LIVELY)
        else if (a.draft !== b.draft || a.aim !== b.aim || a.selectedId !== b.selectedId || a.tool !== b.tool) wake(REST)
      }),
    ]
    return () => {
      for (const f of stop) f()
      gl.domElement.removeEventListener('pointerdown', press)
      gl.domElement.removeEventListener('pointermove', point)
      gl.domElement.removeEventListener('webglcontextrestored', restored)
      for (const type of releases) window.removeEventListener(type, release)
      image.dispose()
      s.image = null
      pace.moving = false
      gl.shadowMap.autoUpdate = true
    }
  }, [get])

  useFrame(({ gl, scene, camera, controls }) => {
    const s = state.current
    if (!s.turn || !s.image) return
    const now = performance.now()
    const cost = s.turn.poll(now)
    if (cost === 'busy') return
    if (cost !== null) {
      if (s.drew === 'fine') s.fineCost = cost
      else if (s.drew === 'draft') s.ratio = Math.min(DRAFT_RATIO.max, Math.max(DRAFT_RATIO.min, s.ratio * (cost > DRAFT_BUDGET_MS ? 0.92 : cost < DRAFT_BUDGET_MS * 0.6 ? 1.06 : 1)))
    }
    if (hasMoved(s.seen, camera)) {
      s.movedAt = now
      s.fine = false
    }
    const lively = now < s.lively
    const moving = lively || s.pressed || now - s.movedAt < (s.following ? REST_FOLLOWING : REST)
    pace.moving = moving
    if (!moving) s.following = false
    const { minutes } = getEco()
    const stale = now - s.drawnAt > Math.max(RENEW, s.fineCost * RENEW_SHARE) && (minutes !== s.minutes || useEditor.getState().draft !== null)
    // Con la cámara ya parada no hace falta repetir la misma imagen mientras se espera a definirla.
    const waiting = moving ? !lively && s.movedAt < s.drawnAt : s.fine && !stale
    if (waiting && !pace.repaint) return

    s.turn.begin(now)
    if (waiting) s.drew = 'moved'
    else if (moving && !lively) {
      const { target } = (controls ?? {}) as { target?: Vector3 }
      const seen = target ? s.image.follow(scene, camera as PerspectiveCamera, target) : 'turned'
      s.following = seen !== 'turned'
      s.drew = seen === 'followed' ? 'moved' : seen === 'far' ? 'fine' : 'draft'
    } else s.drew = moving ? 'draft' : 'fine'

    if (s.drew !== 'moved') {
      if (s.drew === 'fine' || (lively && now - s.shadowAt > DRAFT_SHADOW_EVERY)) {
        gl.shadowMap.needsUpdate = true
        s.shadowAt = now
      }
      s.image.draw(scene, camera as PerspectiveCamera, s.drew === 'fine' ? FINE_RATIO : s.ratio, s.drew === 'fine')
      s.fine = s.drew === 'fine'
      s.minutes = minutes
    } else if (waiting) s.image.repeat()
    pace.repaint = false
    s.turn.end()
    s.drawnAt = now
  }, 1)
  return null
}
