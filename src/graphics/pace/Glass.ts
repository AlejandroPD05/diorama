import { CustomBlending, Matrix4, type Mesh, MeshBasicMaterial, OneFactor, OneMinusSrcAlphaFactor, type PerspectiveCamera, type Scene, ShaderMaterial, type WebGLRenderer } from 'three'
import { FULL_SCREEN_VERTEX, type FullScreen } from './FullScreen'
import { layersOf, picture, renderOnly } from './KeyView'

/** Resolución de las paredes con la cámara en marcha. Son tan lisas que apenas se nota. */
const MOVING = 0.27

/** Cristal en vivo. Las paredes y el vaho llenan mucha pantalla y no hacen falta nítidos en marcha; los cantos sí, y cuestan poco. */
export class Glass {
  private readonly gl: WebGLRenderer
  private readonly full: FullScreen
  private readonly panes = picture(null, true)
  private readonly seen = new Matrix4()
  private ratio = 0
  private readonly occluder = new MeshBasicMaterial({ colorWrite: false })
  private readonly over = new ShaderMaterial({
    uniforms: { tColor: { value: this.panes.texture } }, vertexShader: FULL_SCREEN_VERTEX,
    fragmentShader: 'uniform sampler2D tColor; varying vec2 vUv; void main() { gl_FragColor = texture2D(tColor, vUv); }',
    transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, depthTest: false, depthWrite: false,
  })

  constructor(gl: WebGLRenderer, full: FullScreen) {
    this.gl = gl
    this.full = full
  }

  /** La luz, el vaho o el recipiente han cambiado. */
  forget(): void {
    this.ratio = 0
  }

  /** Prepara las paredes. Con la cámara quieta sirven las de la última vez. */
  prepare(scene: Scene, camera: PerspectiveCamera, size: { width: number; height: number }, sharp: number, moving: boolean): void {
    const ratio = moving ? sharp * MOVING : sharp
    view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    if (this.ratio >= ratio && this.seen.equals(view)) return
    this.seen.copy(view)
    this.ratio = ratio
    const { gl, panes } = this
    panes.setSize(Math.round(size.width * ratio), Math.round(size.height * ratio))
    gl.setRenderTarget(panes)
    gl.clear()
    const layers = layersOf(scene)
    // La peana asoma por delante del pie del cristal, y el pomo, por encima de la tapa.
    scene.overrideMaterial = this.occluder
    const vessel: Mesh[] = []
    scene.getObjectByName('vessel')?.traverse((o) => vessel.push(o as Mesh))
    renderOnly(gl, scene, camera, layers.content.filter((m) => vessel.includes(m)))
    scene.overrideMaterial = null
    renderOnly(gl, scene, camera, layers.panes)
  }

  /** Pone el cristal sobre lo que ya hay en el lienzo. */
  draw(scene: Scene, camera: PerspectiveCamera): void {
    this.full.paint(this.gl, this.over)
    renderOnly(this.gl, scene, camera, layersOf(scene).edges)
  }

  dispose(): void {
    this.panes.dispose()
    this.occluder.dispose()
    this.over.dispose()
  }
}

const view = new Matrix4()
