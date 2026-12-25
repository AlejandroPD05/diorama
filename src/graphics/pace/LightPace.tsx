import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { type Camera, Matrix4, PerspectiveCamera, type Scene, Vector3, type WebGLRenderer } from 'three'
import { useEditor } from '@/state/editor'
import { CONTAINERS } from '@/domain/containers'
import type { DioramaDesign } from '@/domain/types'
import { clock, getEco, useStudio } from '@/state/studio'
import { Pacer } from './chunks'
import { FullScreen } from './FullScreen'
import { Glass } from './Glass'
import { KeyView, layersOf, picture, renderOnly } from './KeyView'
import { OrbitForecast, placeOf, reachOf, turnTo } from './orbit'
import { Relief } from './Relief'
import { azimuthOf, isUsable, LATER, missing, nextInRing, type Place, RING_VIEWS } from './ring'
import { finestRatio, renewal } from './renewal'
import { pace } from './signal'
import { Surroundings } from './Surroundings'

/** Quietud que se espera antes de definir la imagen (ms). */
const REST = 140
/** Lo que duran las animaciones tras un cambio: la tapa, el paso de claro a oscuro, la tierra que se moja (ms). */
const LIVELY = 1200
/** Lo que tardan como mucho en montarse las guías de edición tras un cambio (ms). */
const GUIDES = 300
/** Renovar la mesa y las vistas de alrededor porque pasa el tiempo ocupa como mucho una décima parte. */
const RENEW_SHARE = 10
/** Fundido de una imagen quieta a la siguiente (ms), y cada cuánto avanza: a cada fotograma quitaría sitio a la que viene detrás. */
const FADE = { total: 400, step: 66 }
/** Velocidad a partir de la que el tiempo vuela. */
const RACING = 20
/** Trabajo por turno (ms): con la cámara en marcha, lo que deja sitio para girar la imagen; si no, sin que la página lo note. */
const TURN = { moving: 18, still: 26 }
/** Con un cambio reciente y la cámara en marcha, o sin vistas de alrededor, urge más tener la primera que verla nítida. */
const SKETCH = { ratio: 0.4, field: 1.12 }
/** Al modelar el terreno, lo que importa es ver la forma mientras la mano se mueve. */
const SCULPTING = { ratio: 0.35, field: 1 }
/** Imágenes de paso, mientras se gira o se edita: resolución y campo de más. */
const PASSING = { ratio: 0.55, field: 1.12 }
const EDITING = { ratio: 0.55, field: 1 }
/** Al alejarse interesa abarcar más, no verlo más nítido. */
const WIDER = { ratio: 0.4, field: 1.5 }
/** Parte del terrario que puede faltar en una vista antes de pedir otra. */
const CROPPED = 0.12
/** Resolución con la cámara en marcha. Nunca más que la imagen de partida: no se ganaría nada. */
const SHARPEST = 0.7
/** Giro (rad) a partir del cual se nota lo que falta en una vista y se busca en la otra. */
const TORN = 0.06
/** Giro de más (rad) que se perdona a una vista por ser nítida. */
const SHARPER = 0.1
/** Giro (rad) a partir del cual vale también una vista con otra luz. */
const LAST_RESORT = 0.6
/** Más allá de este giro (rad) el relieve ya no engaña y se prefiere esperar una imagen nueva. */
const TOO_FAR = 1.1

/** El navegador avisa a veces con medio segundo de retraso (ms). */
const LATE = 160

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

  /** El lienzo se ha vaciado: hay que volver a componer sin esperar a nada. */
  drop(): void {
    if (this.fence) this.c.deleteSync(this.fence)
    this.fence = null
  }

  end(): void {
    this.fence = this.c.fenceSync(this.c.SYNC_GPU_COMMANDS_COMPLETE, 0)
    this.c.flush()
  }

  /** Milisegundos que costó, una sola vez; `null` si no hay nada que esperar y `'busy'` si aún dibuja. */
  poll(now: number): number | null | 'busy' {
    if (!this.fence) return null
    if (now - this.began < LATE && !this.c.isContextLost() && this.c.getSyncParameter(this.fence, this.c.SYNC_STATUS) !== this.c.SIGNALED) return 'busy'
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

/** ¿Es la misma vista, también en tamaño y encuadre? */
function looksFrom(a: PerspectiveCamera, b: PerspectiveCamera): boolean {
  const same = (m: Matrix4, n: Matrix4) => m.elements.every((v, i) => Math.abs(v - n.elements[i]!) < 1e-5)
  return same(a.matrixWorld, b.matrixWorld) && same(a.projectionMatrix, b.projectionMatrix)
}

const lookFrom = new Vector3()
const lookNow = new Vector3()
/** Ángulo entre dos posiciones de la cámara, visto desde el terrario. */
const angleBetween = (a: Camera, b: Camera, target: Vector3) => lookFrom.copy(a.position).sub(target).angleTo(lookNow.copy(b.position).sub(target))

/** Tamaño al que se compone la miniatura del proyecto. */
const PORTRAIT = { width: 480, height: 360 }

/** Giro (rad) que admite la vista más cercana antes de pedir otra: con la corona hecha, casi nunca; sin ella, enseguida. */
const NEAR = { ring: 0.34, alone: 0.12 }

interface Near { view: KeyView; angle: number; lacks: number }

/** Radio de la esfera que contiene el recipiente. */
function radiusOf({ container }: DioramaDesign): number {
  const { height, footprint } = CONTAINERS[container]
  return Math.hypot(height / 2, footprint.shape === 'rect' ? Math.hypot(footprint.halfX, footprint.halfZ) : footprint.radius)
}

/** Vistas guardadas y lo que hace falta para mirarlas. */
class Album {
  /** Las dos que se ven, la más cercana delante; la que se está dibujando. */
  front: KeyView
  back: KeyView
  next: KeyView
  /** Vistas alrededor del terrario, preparadas con la cámara quieta. */
  readonly ring: { view: KeyView; place: Place | null }[]
  readonly around: Surroundings
  readonly glass: Glass
  readonly forecast = new OrbitForecast()
  readonly pacer = new Pacer()
  readonly turn: Turn
  /** Lo guardado es de antes del último cambio: vale hasta que llegue lo nuevo, pero no para mezclarlo. */
  stale = false
  /** Radio del recipiente. */
  radius = 1
  private readonly relief: Relief
  private readonly full = new FullScreen()
  /** La imagen antes de llevarla al lienzo: ampliada si la cámara está en marcha, y suavizada si no. */
  private readonly frame = picture(null, true, true)

  constructor(gl: WebGLRenderer) {
    this.front = new KeyView(gl, this.full)
    this.back = new KeyView(gl, this.full)
    this.next = new KeyView(gl, this.full)
    this.ring = Array.from({ length: RING_VIEWS }, () => ({ view: new KeyView(gl, this.full), place: null }))
    this.around = new Surroundings(gl, this.full)
    this.glass = new Glass(gl, this.full)
    this.relief = new Relief(gl, this.full)
    this.turn = new Turn(gl)
  }

  /** La recién dibujada entra y sale la más antigua. */
  turnPage(): void {
    ;[this.front, this.back, this.next] = [this.next, this.front, this.back]
    this.glass.forget()
    if (!this.stale) return
    this.stale = false
    this.back.valid = false
    this.emptyRing()
  }

  private emptyRing(): void {
    for (const r of this.ring) r.place = null
  }

  /** La recién dibujada pasa a la corona. */
  keep(index: number, place: Place): void {
    const slot = this.ring[index]!
    ;[slot.view, this.next] = [this.next, slot.view]
    slot.place = place
  }

  /** Las dos más cercanas a donde se mira, la mejor primero. */
  nearest(camera: PerspectiveCamera, target: Vector3, now: Place): Near[] {
    const rank = (views: KeyView[]) => views.filter((v) => v.valid).map((view) => ({ view, angle: angleBetween(view.camera, camera, target), lacks: this.lacks(view, camera, target) }))
    const ranked = rank([this.front, this.back, ...this.ring.filter((r) => r.place && isUsable(r.place, now)).map((r) => r.view)])
    // Con el tiempo muy acelerado la corona es de otra hora, pero peor es quedarse sin imagen.
    if (ranked.every((r) => r.angle > LAST_RESORT)) ranked.push(...rank(this.ring.filter((r) => r.place && !isUsable(r.place, now) && r.place.aspect === now.aspect).map((r) => r.view)))
    // A igual distancia, la más nítida, siempre que no le falte nada.
    const worth = (r: Near) => r.angle + r.lacks - Math.min(1, r.view.ratio) * SHARPER
    ranked.sort((a, b) => worth(a) - worth(b))
    const best = ranked[0]
    if (!best) return []
    const other = ranked.find((r) => r.angle < TOO_FAR && angleBetween(r.view.camera, best.view.camera, target) > TORN)
    return other ? [best, other] : [best]
  }

  /** Parte del terrario que se ve desde `camera` y que la vista no tiene. */
  private lacks(view: KeyView, camera: PerspectiveCamera, target: Vector3): number {
    return missing(reachOf(view.camera, target), reachOf(camera, target), this.radius)
  }

  /** Giro hasta la vista más cercana de la corona. */
  reach(camera: PerspectiveCamera, target: Vector3, now: Place): number {
    return Math.min(Infinity, ...this.ring.filter((r) => r.view.valid && r.place && isUsable(r.place, now) && this.lacks(r.view, camera, target) < CROPPED).map((r) => angleBetween(r.view.camera, camera, target)))
  }

  forget(): void {
    this.glass.forget()
    this.around.valid = false
    this.emptyRing()
    for (const k of [this.front, this.back, this.next]) {
      k.cancel()
      k.valid = false
    }
  }

  /** La imagen anterior es de la misma vista y se puede fundir con la nueva. */
  canFade(camera: PerspectiveCamera): boolean {
    return [this.front, this.back].every((v) => v.valid && v.whole && looksFrom(v.camera, camera))
  }

  /** Lo que se ve desde `camera`: contenido, alrededores, guías de edición y cristal. `old` es lo que aún queda de la imagen anterior. */
  compose(gl: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, near: Near[], size: { width: number; height: number }, sharp: number, moving: boolean, old: number): void {
    const { frame } = this
    const front = near[0]!.view
    const back = near[0]!.angle > TORN ? near[1]?.view : undefined
    const { guides } = layersOf(scene)
    this.glass.prepare(scene, camera, size, sharp, moving)
    if (moving) this.around.prepare(scene, camera, size, sharp)
    const ratio = moving ? Math.min(sharp * SHARPEST, front.ratio) : sharp
    frame.setSize(Math.round(size.width * ratio), Math.round(size.height * ratio))
    gl.setRenderTarget(frame)
    gl.clear()
    if (!moving && front.whole && looksFrom(front.camera, camera)) {
      this.relief.exact(front)
      if (old > 0) this.relief.exact(this.back, old)
    } else {
      this.relief.draw(front, camera, 2, !!back)
      if (back) this.relief.draw(back, camera, 1, false)
      if (moving) this.around.drawSoft()
      else this.around.draw(scene, camera)
    }
    if (guides.length) renderOnly(gl, scene, camera, guides)
    this.glass.draw(scene, camera)
    gl.setRenderTarget(null)
    this.relief.copy(frame, !moving)
  }

  dispose(): void {
    for (const r of this.ring) r.view.dispose()
    for (const d of [this.front, this.back, this.next, this.around, this.glass, this.relief, this.full, this.frame]) d.dispose()
  }
}

type Job = 'fine' | 'finer' | 'passing' | 'editing' | 'around' | 'ring'
const ORIGIN = new Vector3()

/**
 * Ritmo sin tarjeta gráfica. Dibujar el terrario entero cuesta más de lo que dura un fotograma aunque sea en
 * pequeño, así que se dibuja por trozos en otra parte y, mientras tanto, lo que se mueve es la última imagen
 * con su relieve. Tiene prioridad positiva: React Three Fiber deja entonces de dibujar por su cuenta, pero la
 * escena se sigue actualizando.
 */
export function LightPace() {
  const get = useThree((s) => s.get)
  const state = useRef({
    album: null as Album | null, seen: new Matrix4(), movedAt: 0, startedAt: 0, lively: 0, pressed: false,
    /** La imagen que se ve corresponde a la escena; a la escena y a la cámara, a la resolución de la pantalla (1) o a más (2); y la mesa guardada, a la escena. */
    fresh: false, fine: 0, surrounded: false,
    /** La imagen en curso renueva las sombras. */
    cast: false,
    job: null as Job | null, jobAt: 0, drawnAt: 0, cost: 0, minutes: -1, target: 0, passing: 400,
    /** Ha cambiado algo más que la luz. */
    altered: true,
    /** Hay animaciones en marcha: cuando acaben, las sombras y las vistas de antes ya no valen. */
    settling: false,
    width: 0, height: 0,
    slot: 0, place: null as Place | null, ringAt: 0, guiding: 0,
    /** Hora de la mesa guardada. */
    tableMinutes: 0, jobMinutes: 0,
    racing: false, stopped: false, fadeAt: 0, fadedAt: 0,
  })

  useEffect(() => {
    const s = state.current
    const { gl } = get()
    const album = new Album(gl)
    s.album = album
    if (import.meta.env.DEV) Object.assign(window, { __album: album })
    s.fresh = s.surrounded = false
    s.fine = 0
    gl.shadowMap.autoUpdate = false
    /** La escena ha cambiado y puede seguir cambiando `ms` más. */
    const wake = (ms: number) => {
      s.lively = Math.max(s.lively, performance.now() + ms)
      s.fresh = s.surrounded = false
      s.fine = 0
      s.altered = s.settling = true
    }
    // Con el botón pulsado el gesto sigue, aunque la mano se pare.
    const press = () => {
      s.pressed = true
    }
    const release = () => {
      // Mientras se modela no se renuevan las sombras.
      if (s.pressed && useEditor.getState().tool.kind === 'sculpt') wake(0)
      s.pressed = false
    }
    // Las guías se dibujan en vivo sobre la imagen: basta con volver a componerla, también cuando ya estén montadas.
    const guides = () => {
      s.guiding = performance.now() + GUIDES
    }
    const point = () => {
      if (useEditor.getState().tool.kind === 'sculpt') guides()
    }
    const releases = ['pointerup', 'pointercancel', 'blur'] as const
    // Tras reiniciarse la gráfica, las imágenes guardadas están vacías.
    const restored = () => {
      album.forget()
      wake(0)
    }
    pace.portrait = (camera, target) => {
      const near = album.nearest(camera, target, placeOf(camera, target, getEco().minutes))
      if (!near[0] || s.altered || album.stale) return 'later'
      if (near[0].lacks > CROPPED) return 'cropped'
      gl.autoClear = false
      album.compose(gl, get().scene, camera, near, PORTRAIT, 1, false, 0)
      gl.autoClear = true
      album.glass.forget()
      pace.repaint = true
      return 'drawn'
    }
    gl.domElement.addEventListener('pointerdown', press)
    gl.domElement.addEventListener('pointermove', point)
    gl.domElement.addEventListener('webglcontextrestored', restored)
    for (const type of releases) window.addEventListener(type, release)
    const stop = [
      useStudio.subscribe((a, b) => {
        // `changes` recoge también la hora de la luz, el modo y las acciones; el ritmo y el nombre no se ven en la escena.
        // Un salto de días no toca nada de golpe: la imagen ya sigue al reloj.
        const changed = a.changes !== b.changes && a.paused === b.paused && a.speed === b.speed && a.projectName === b.projectName && !clock.queuedMinutes
        // Otro terrario: el anterior no sirve ni como borrador.
        if (a.epoch !== b.epoch || a.design.container !== b.design.container) album.forget()
        if (changed || a.design !== b.design || a.theme !== b.theme || a.observing !== b.observing || a.epoch !== b.epoch) wake(LIVELY)
      }),
      useEditor.subscribe((a, b) => {
        if (a.pour !== b.pour) wake(LIVELY)
        else if (a.draft !== b.draft || a.aim !== b.aim || a.selectedId !== b.selectedId || a.tool !== b.tool || a.landing !== b.landing) guides()
      }),
    ]
    return () => {
      for (const f of stop) f()
      gl.domElement.removeEventListener('pointerdown', press)
      gl.domElement.removeEventListener('pointermove', point)
      gl.domElement.removeEventListener('webglcontextrestored', restored)
      for (const type of releases) window.removeEventListener(type, release)
      pace.portrait = null
      album.dispose()
      s.album = null
      s.job = null
      pace.moving = pace.exposing = pace.racing = false
      gl.shadowMap.autoUpdate = true
    }
  }, [get])

  useFrame(({ gl, scene, camera, controls, size, viewport }) => {
    const s = state.current
    const { album } = s
    if (!album || !(camera instanceof PerspectiveCamera)) return
    const now = performance.now()
    // Al cambiar de tamaño el lienzo queda en blanco.
    const resized = size.width !== s.width || size.height !== s.height
    if (resized) {
      s.width = size.width
      s.height = size.height
      s.fine = 0
      album.turn.drop()
    }
    const cost = album.turn.poll(now)
    if (cost === 'busy') return
    if (cost !== null && s.target) album.pacer.learn(cost, s.target)
    s.target = 0

    const target = (controls as { target?: Vector3 } | null)?.target ?? ORIGIN
    const turned = hasMoved(s.seen, camera)
    album.forecast.watch(camera, target, now)
    if (turned) {
      if (now - s.movedAt > REST) s.startedAt = now
      s.movedAt = now
      s.fine = 0
    }
    const lively = now < s.lively
    const moving = now - s.movedAt < REST
    // Con la cámara en marcha se espera: renovarlo todo a medio giro lo dejaría a jirones.
    if (s.settling && !lively && !moving) {
      s.settling = s.fresh = s.surrounded = false
      s.fine = 0
      s.altered = true
    }
    pace.moving = moving || lively || s.pressed
    const { minutes } = getEco()
    const { mode, paused, speed } = useStudio.getState()
    const stopped = mode === 'creative' || (paused && !clock.queuedMinutes)
    const racing = !stopped && (clock.queuedMinutes > 0 || speed >= RACING)
    // Al frenar, lo que se estaba dibujando es de otra hora, y la luz se ha quedado en ella.
    const brakes = (s.racing && !racing) || (s.job !== null && stopped && !s.stopped && s.jobMinutes !== minutes)
    s.stopped = stopped
    s.racing = pace.racing = racing
    if (brakes) {
      album.next.cancel()
      s.job = null
      s.fresh = false
      // Este fotograma se cede: en el siguiente la luz salta a su hora y ya se puede dibujar con ella.
      pace.racing = true
      pace.exposing = false
      pace.repaint ||= turned || resized
      return
    }
    if (!pace.moving && !s.job) {
      const due = renewal({ racing, stopped, behind: Math.abs(minutes - s.minutes), sinceDrawn: now - s.drawnAt, cost: s.cost })
      if (due) s.fresh = false
    }

    const sharp = Math.min(viewport.initialDpr, 1)
    // Con el tiempo más rápido la imagen dura poco: no da tiempo a apreciarla.
    const finest = !racing && (stopped || speed === 1) ? finestRatio(size.width * sharp, size.height * sharp) : 0
    const begin = (job: Job, shot: { ratio: number; field: number }, lead = 0) => {
      s.job = job
      s.jobAt = now
      s.jobMinutes = minutes
      gl.autoClear = false
      if (job === 'around') {
        album.around.begin()
        return
      }
      shooter.copy(camera, false)
      shooter.updateMatrixWorld()
      if (lead) album.forecast.advance(shooter, target, lead)
      if (job === 'ring') {
        turnTo(shooter, target, azimuthOf(s.slot))
        s.place = placeOf(shooter, target, minutes)
      }
      // Que haya pasado el tiempo puede esperar a que la cámara se pare.
      const sculpting = job === 'editing' && s.pressed && useEditor.getState().tool.kind === 'sculpt'
      const shadows = !sculpting && (s.altered || (!s.fresh && job !== 'passing'))
      s.cast = shadows
      if (s.altered) album.stale = true
      s.altered = false
      if (sculpting) s.fresh = true
      if (shadows) {
        s.fresh = true
        s.minutes = minutes
      }
      // Las que se miran de lado no necesitan mesa ni fondo: esos van en vivo.
      const whole = job !== 'passing' && job !== 'ring'
      album.next.begin(scene, size, { camera: shooter, ratio: shot.ratio * sharp, field: shot.field, shadows, whole }, album.pacer.budget(moving ? TURN.moving : TURN.still))
    }

    const place = placeOf(camera, target, minutes)
    album.radius = radiusOf(useStudio.getState().design)
    const { around } = album
    const bare = !around.valid || around.outdated
    let near = album.nearest(camera, target, place)
    // Nada de lo guardado sirve: se dibuja otra de una vez, aunque se note.
    const lost = !near[0] || (turned && near[0].angle > TOO_FAR)
    const waits = s.job === 'around' || s.job === 'ring'
    /** Lo guardado enseña el terrario tal como está, salvo por la luz. */
    const same = !s.altered && !album.stale
    if ((s.job === 'fine' || s.job === 'finer') && moving && same) {
      album.next.cancel()
      s.job = null
      if (s.cast) s.fresh = false
    }
    // Al parar interesa la imagen exacta, no la que se estaba adelantando.
    if (s.job && (lost || (s.job === 'passing' && !moving && !s.pressed) || (waits && !same) || (s.job === 'ring' && moving) || (s.job === 'around' && moving && !bare))) {
      album.next.cancel()
      s.job = null
    }
    if (!s.job) {
      if (lost) begin('editing', EDITING)
      else if (moving && bare && same && !lively && (!around.valid || now > s.ringAt)) begin('around', EDITING)
      else if (moving && same) {
        const cropped = near[0]!.lacks > CROPPED
        const alone = near[0]!.angle > NEAR.alone && album.reach(camera, target, place) > NEAR.ring
        if ((alone || cropped) && now - s.startedAt > 50) begin('passing', cropped ? WIDER : album.reach(camera, target, place) > LAST_RESORT ? SKETCH : PASSING, s.passing * 1.5)
      } else if (!s.fresh || (!s.fine && !racing)) {
        const draft = lively || moving || racing
        if (draft && moving && !same && around.valid) begin('passing', SKETCH, s.passing * 1.3)
        else if (draft) begin('editing', s.pressed && useEditor.getState().tool.kind === 'sculpt' ? SCULPTING : EDITING)
        // Si ya se ve la mejor, la siguiente también: pasar por la otra se notaría.
        else if (finest && s.fine === 2) begin('finer', { ratio: finest, field: 1 })
        else begin('fine', { ratio: 1, field: 1 })
      } else if (racing) {
        // Ni la mesa ni las vistas de alrededor servirían un segundo después.
      } else if (!s.surrounded && !s.pressed) begin('around', EDITING)
      else if (now > s.ringAt && Math.abs(minutes - s.tableMinutes) > LATER) begin('around', EDITING)
      else {
        const slot = now > s.ringAt ? nextInRing(album.ring.map((r) => (r.view.valid ? r.place : null)), place) : null
        if (slot !== null) {
          s.slot = slot
          begin('ring', PASSING)
        } else if (finest && s.fine === 1 && !s.pressed) begin('finer', { ratio: finest, field: 1 })
      }
    }

    let changed = turned || resized || pace.repaint || now < s.guiding
    gl.autoClear = false
    if (s.job) {
      s.target = moving ? TURN.moving : TURN.still
      const step = (budget: number) => (s.job === 'around' ? album.around.step(scene, camera) : album.next.step(scene, budget))
      let done = step(album.pacer.budget(s.target))
      while (lost && !done) done = step(Infinity)
      if (done) {
        // Renovar la mesa y la corona porque pasa el tiempo no puede ocupar al procesador sin parar.
        const pause = now + (now - s.jobAt) * RENEW_SHARE
        if (s.job === 'around') {
          if (s.surrounded || moving) s.ringAt = pause
          s.surrounded = true
          s.tableMinutes = s.jobMinutes
        } else if (s.job === 'ring') {
          const again = album.ring[s.slot]!.place
          if (again && Math.abs(again.phi - s.place!.phi) < 1e-3) s.ringAt = pause
          album.keep(s.slot, s.place!)
        } else {
          s.cost = now - s.jobAt
          if (s.job === 'passing') s.passing = Math.min(900, Math.max(120, s.cost))
          album.turnPage()
          // Lo que se acaba de colocar ya sale en la imagen.
          if (!s.altered) useEditor.getState().land()
          s.fadeAt = !moving && album.canFade(camera) ? now : 0
          s.fine = turned ? 0 : s.job === 'fine' ? 1 : s.job === 'finer' ? 2 : 0
          s.drawnAt = now
          near = album.nearest(camera, target, place)
          changed = true
        }
        s.job = null
      }
    }
    if (moving) s.fadeAt = 0
    const old = s.fadeAt ? 1 - (now - s.fadeAt) / FADE.total : 0
    if (old <= 0) {
      changed ||= s.fadeAt > 0
      s.fadeAt = 0
    }
    if (old > 0 && now - s.fadedAt >= FADE.step) changed = true
    if (changed && near[0]) {
      s.fadedAt = now
      album.compose(gl, scene, camera, near, size, sharp, moving, Math.max(0, old))
      if (moving) s.target += 18
    }
    gl.autoClear = true
    pace.repaint = false
    pace.exposing = s.job !== null && !moving && !lively
    if (changed || s.target) {
      album.turn.begin(now)
      album.turn.end()
    }
  }, 1)
  return null
}

const shooter = new PerspectiveCamera()
