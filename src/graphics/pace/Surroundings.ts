import { EqualStencilFunc, HalfFloatType, type Mesh, type PerspectiveCamera, NoBlending, type Scene, ShaderMaterial, Vector3, WebGLRenderTarget, type WebGLRenderer } from 'three'
import { createBakedTableMaterial } from '../lighting/bakedTable'
import { stage, studio } from '../shared/studio'
import { FULL_SCREEN_VERTEX, type FullScreen } from './FullScreen'
import { picture, renderOnly } from './KeyView'

const SIZE = 1536
/** Resolución con la cámara en marcha: el fondo es liso y la veta de la mesa se difumina un poco. */
const MOVING = 0.4
/** Franjas en que se reparte el trabajo. */
const BANDS = 12

/** Diferencias con la luz de ahora a partir de las que la mesa guardada desentona: tema, dirección (rad) y brillo. */
const OFF = { dark: 0.1, turn: 0.35, glow: 1.25 }

/** La luz de un momento, en lo que afecta a la mesa. */
class Glow {
  private readonly sun = new Vector3()
  private dark = 0
  private glow = 1

  read(): this {
    const { r, g, b } = studio.uRoom.value
    this.sun.copy(studio.uSunDir.value)
    this.dark = stage.uDark.value
    this.glow = r + g + b + 0.02
    return this
  }

  copy(other: Glow): void {
    this.sun.copy(other.sun)
    this.dark = other.dark
    this.glow = other.glow
  }

  differs(other: Glow): boolean {
    const ratio = this.glow / other.glow
    return Math.abs(this.dark - other.dark) > OFF.dark || this.sun.angleTo(other.sun) > OFF.turn || ratio > OFF.glow || ratio < 1 / OFF.glow
  }
}

const now = new Glow()

const createTable = () => new WebGLRenderTarget(SIZE, SIZE, { type: HalfFloatType, depthBuffer: false })

/** Mesa y fondo en vivo. La mesa, que es lo más caro de la escena, se calcula una vez y se guarda vista desde arriba. */
export class Surroundings {
  /** La mesa guardada sirve, aunque sea de hace un momento. */
  valid = false
  private band = BANDS
  private readonly gl: WebGLRenderer
  /** La que se ve y la que se está calculando: a medias no se puede enseñar. */
  private table = createTable()
  private next = createTable()
  private readonly light = new Glow()
  private readonly nextLight = new Glow()
  private readonly material: ShaderMaterial
  private readonly full: FullScreen
  private readonly soft = picture(null, true)
  private readonly under = new ShaderMaterial({
    uniforms: { tColor: { value: this.soft.texture } }, vertexShader: FULL_SCREEN_VERTEX,
    fragmentShader: 'uniform sampler2D tColor; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(tColor, vUv).rgb, 1.0); }',
    blending: NoBlending, depthTest: false, depthWrite: false, stencilWrite: true, stencilFunc: EqualStencilFunc,
  })

  constructor(gl: WebGLRenderer, full: FullScreen) {
    this.gl = gl
    this.full = full
    this.material = createBakedTableMaterial(this.table.texture)
  }

  /** La luz ya no es la de la mesa guardada. */
  get outdated(): boolean {
    return now.read().differs(this.light)
  }

  begin(): void {
    this.band = 0
    this.nextLight.read()
  }

  /** Calcula otra franja. Devuelve si era la última. */
  step(scene: Scene, camera: PerspectiveCamera): boolean {
    const mesh = scene.getObjectByName('table') as Mesh | undefined
    if (!mesh) return true
    const table = this.next
    const height = SIZE / BANDS
    table.scissorTest = true
    table.scissor.set(0, this.band * height, SIZE, height)
    this.gl.setRenderTarget(table)
    stage.uFlatten.value = 1
    const { frustumCulled } = mesh
    mesh.frustumCulled = false
    renderOnly(this.gl, scene, camera, [mesh])
    mesh.frustumCulled = frustumCulled
    stage.uFlatten.value = 0
    this.gl.setRenderTarget(null)
    if (++this.band < BANDS) return false
    ;[this.table, this.next] = [this.next, this.table]
    this.material.uniforms.tTable!.value = this.table.texture
    this.light.copy(this.nextLight)
    this.valid = true
    return true
  }

  /** Rellena lo que el terrario deja libre. */
  draw(scene: Scene, camera: PerspectiveCamera): void {
    const sky = scene.getObjectByName('sky') as Mesh | undefined
    const mesh = scene.getObjectByName('table') as Mesh | undefined
    if (!sky || !mesh) return
    // El fondo solo se calcula donde no hay terrario.
    const backdrop = sky.material as ShaderMaterial
    backdrop.stencilWrite = true
    backdrop.stencilFunc = EqualStencilFunc
    if (this.valid && !this.outdated) {
      const { material } = mesh
      mesh.material = this.material
      renderOnly(this.gl, scene, camera, [mesh])
      mesh.material = material
      renderOnly(this.gl, scene, camera, [sky])
    } else {
      // Sin mesa guardada que sirva se dibuja la de verdad, que se funde con el fondo: los dos a la vez, en su orden.
      renderOnly(this.gl, scene, camera, [sky, mesh])
    }
    backdrop.stencilWrite = false
  }

  /** Lo mismo, de antemano y a poca resolución; `drawSoft` lo coloca. */
  prepare(scene: Scene, camera: PerspectiveCamera, size: { width: number; height: number }, sharp: number): void {
    this.soft.setSize(Math.round(size.width * sharp * MOVING), Math.round(size.height * sharp * MOVING))
    this.gl.setRenderTarget(this.soft)
    this.gl.clear()
    this.draw(scene, camera)
  }

  drawSoft(): void {
    this.full.paint(this.gl, this.under)
  }

  dispose(): void {
    this.soft.dispose()
    this.under.dispose()
    this.table.dispose()
    this.next.dispose()
    this.material.dispose()
  }
}
