import {
  Color, DepthTexture, FloatType, LinearFilter, type Mesh, NearestFilter, NoBlending, type Object3D, PerspectiveCamera, RedFormat, type Scene,
  ShaderMaterial, SRGBColorSpace, UnsignedIntType, Vector2, WebGLRenderTarget, type WebGLRenderer,
} from 'three'
import { RENDER_ORDER } from '../contracts'
import { studio } from '../shared/studio'
import { type Chunk, split, take } from './chunks'
import { FULL_SCREEN_VERTEX, type FullScreen } from './FullScreen'
import { SMOOTH_GLSL } from './smooth'

/** Casillas del relieve a lo ancho, en las imágenes nítidas y en las demás. Cada una cuesta un vértice en cada paso de la cámara. */
const COLUMNS = { sharp: 190, rough: 128 }

/** Contenido, paredes de cristal y vaho, cantos de cristal, y guías de edición. */
export type Layer = 'content' | 'panes' | 'edges' | 'guides'

/** El cristal va aparte: se ve a través de él y sus reflejos cambian con cada paso de la cámara. */
export function layersOf(scene: Scene): Record<Layer, Mesh[]> {
  const out: Record<Layer, Mesh[]> = { content: [], panes: [], edges: [], guides: [] }
  const visit = (o: Object3D, guide: boolean) => {
    if (!o.visible) return
    const inside = guide || o.name === 'editor-overlay'
    const { isMesh, renderOrder } = o as Mesh
    if (isMesh) out[inside ? 'guides' : renderOrder > RENDER_ORDER.glassFront ? 'edges' : renderOrder >= RENDER_ORDER.condensation ? 'panes' : 'content'].push(o as Mesh)
    for (const child of o.children) visit(child, inside)
  }
  visit(scene, false)
  return out
}

/** Dibuja solo algunas mallas. Con capas y no con `visible`, que ocultaría también a los hijos. */
export function renderOnly(gl: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, some: Iterable<Mesh>): void {
  const masks = new Map<Mesh, number>()
  // Se mira de nuevo cada vez: entre un trozo y el siguiente la escena puede haber cambiado.
  for (const group of Object.values(layersOf(scene))) {
    for (const mesh of group) {
      masks.set(mesh, mesh.layers.mask)
      mesh.layers.mask = 0
    }
  }
  for (const mesh of some) mesh.layers.mask = masks.get(mesh) ?? mesh.layers.mask
  gl.render(scene, camera)
  for (const [mesh, mask] of masks) mesh.layers.mask = mask
}

/** La malla o, si React la ha cambiado por otra a mitad de la imagen, la que ocupa su lugar. */
function current(scene: Scene, mesh: Mesh): Mesh | undefined {
  let top: Object3D = mesh
  while (top.parent) top = top.parent
  if (top === scene) return mesh
  return mesh.name ? (scene.getObjectByName(mesh.name) as Mesh | undefined) : undefined
}

type Task = Mesh | 'shadows' | 'relief' | 'finish'

const trianglesOf = (mesh: Mesh) => ((mesh.geometry.index ?? mesh.geometry.attributes.position)?.count ?? 0) / 3 * ((mesh as Mesh & { count?: number }).count ?? 1)

/** Parte de la imagen que puede ocupar una malla. Las que repiten un modelo no declaran su tamaño. */
function coverage(mesh: Mesh, camera: PerspectiveCamera): number {
  if (mesh.name === 'table') return 0.6
  if (!mesh.frustumCulled) return mesh.renderOrder < 0 ? 0.2 : 0.1
  if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere()
  const sphere = mesh.geometry.boundingSphere!.clone().applyMatrix4(mesh.matrixWorld)
  const distance = Math.max(0.1, sphere.center.distanceTo(camera.position))
  const across = (sphere.radius * camera.projectionMatrix.elements[5]!) / distance
  return Math.min(0.5, (across * across * 0.6) / camera.aspect)
}

const orderOf = (mesh: Mesh) => {
  const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
  // El fondo, detrás del contenido: así solo se calcula donde se ve. Lo translúcido, al final.
  return (material?.transparent ? 200 : mesh.renderOrder < 0 ? 100 : 0) + mesh.renderOrder
}

const isAround = (mesh: Mesh) => mesh.name === 'sky' || mesh.name === 'table'

const RELIEF_GLSL = `
precision highp sampler2D;
uniform sampler2D tDepth; uniform vec2 uCell;
varying vec2 vUv;
void main() {
  // Lo más cercano de cada casilla y sus bordes: así lo que se estira al girar es siempre el fondo.
  float d = 1.0;
  for (int j = 0; j < 5; j++) for (int i = 0; i < 5; i++) d = min(d, texture2D(tDepth, vUv + (vec2(float(i), float(j)) * 0.5 - 1.0) * uCell * 0.75).r);
  gl_FragColor = vec4(d, 0.0, 0.0, 1.0);
}`

/** Textura en la que Three dibuja como en el lienzo: con la conversión final de color y mezclando ya convertido. */
export function picture(depthTexture: DepthTexture | null, depthBuffer = depthTexture !== null, stencilBuffer = false): WebGLRenderTarget {
  const t = new WebGLRenderTarget(1, 1, { depthTexture, depthBuffer, stencilBuffer, minFilter: LinearFilter, magFilter: LinearFilter, colorSpace: SRGBColorSpace })
  t.texture.internalFormat = 'RGBA8'
  Object.assign(t, { isXRRenderTarget: true })
  return t
}

/** Dónde colocar la cámara y con cuánto detalle. */
export interface Shot {
  camera: PerspectiveCamera
  /** Píxeles de la imagen por píxel de pantalla. */
  ratio: number
  /** Campo de más, para tener qué enseñar por los bordes al girar. */
  field: number
  shadows: boolean
  /** Con la mesa y el fondo. Sin ellos solo sirve para mirarla sobre `Surroundings`. */
  whole: boolean
}

/**
 * Una vista del terrario con su relieve. Se dibuja por trozos, sin detener la página, y después se puede mirar desde
 * posiciones cercanas sin volver a dibujar nada (`Relief`).
 */
export class KeyView {
  readonly camera = new PerspectiveCamera()
  /** Luz con la que se dibujó. */
  readonly light = new Color()
  valid = false
  whole = false
  /** Píxeles de la imagen por píxel de pantalla. */
  ratio = 1
  columns = 1
  rows = 1
  private queue: Chunk<Task>[] = []
  private readonly gl: WebGLRenderer
  private readonly full: FullScreen
  private readonly depth = new DepthTexture(1, 1, UnsignedIntType)
  private readonly raw = picture(this.depth)
  private readonly clean = picture(null)
  private readonly relief = new WebGLRenderTarget(1, 1, { type: FloatType, format: RedFormat, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false })
  private readonly smooth = new ShaderMaterial({
    uniforms: { tDiffuse: { value: this.raw.texture }, resolution: { value: new Vector2() } },
    vertexShader: FULL_SCREEN_VERTEX, fragmentShader: SMOOTH_GLSL, depthTest: false, depthWrite: false, blending: NoBlending,
  })
  private readonly gather = new ShaderMaterial({
    uniforms: { tDepth: { value: this.depth }, uCell: { value: new Vector2() } },
    vertexShader: FULL_SCREEN_VERTEX, fragmentShader: RELIEF_GLSL, depthTest: false, depthWrite: false, blending: NoBlending,
  })

  constructor(gl: WebGLRenderer, full: FullScreen) {
    this.gl = gl
    this.full = full
  }

  /** Las que tienen más resolución que la pantalla se suavizan solas al reducirlas. */
  get color() { return this.fine ? this.raw.texture : this.clean.texture }
  private get fine() { return this.ratio > 1 }
  get width() { return this.raw.width }
  get height() { return this.raw.height }
  /** Profundidad píxel a píxel; la del relieve va por casillas. */
  get depthMap() { return this.depth }
  get depths() { return this.relief.texture }
  get busy(): boolean { return this.queue.length > 0 }

  /** Prepara otra vista. La anterior se pierde. */
  begin(scene: Scene, size: { width: number; height: number }, { camera, ratio, field, shadows, whole }: Shot, budget: number): void {
    this.valid = false
    this.ratio = ratio
    this.whole = whole
    this.light.copy(studio.uAmbient.value)
    this.camera.copy(camera, false)
    this.camera.zoom = camera.zoom / field
    this.camera.updateProjectionMatrix()
    this.camera.updateMatrixWorld(true)
    const width = Math.max(1, Math.round(size.width * ratio * field))
    const height = Math.max(1, Math.round(size.height * ratio * field))
    this.raw.setSize(width, height)
    if (this.fine) this.clean.setSize(1, 1)
    else this.clean.setSize(width, height)
    this.columns = Math.min(whole ? COLUMNS.sharp : COLUMNS.rough, Math.ceil(width / 4))
    this.rows = Math.max(1, Math.round((this.columns * height) / width))
    this.relief.setSize(this.columns, this.rows)
    this.smooth.uniforms.resolution!.value.set(1 / width, 1 / height)
    this.gather.uniforms.uCell!.value.set(1 / this.columns, 1 / this.rows)

    const pixels = width * height
    const content = layersOf(scene).content.sort((a, b) => orderOf(a) - orderOf(b))
    const plan = (meshes: Mesh[]) => meshes.flatMap((mesh) => split<Task>(mesh, trianglesOf(mesh), coverage(mesh, this.camera) * pixels, budget))
    this.queue = plan(content.filter((mesh) => !isAround(mesh)))
    // El relieve, antes del fondo: así se sabe dónde acaba el terrario.
    this.queue.push({ item: 'relief', cost: pixels * 3e-6, band: null })
    if (whole) this.queue.push(...plan(content.filter(isAround)))
    if (shadows) this.queue.unshift({ item: 'shadows', cost: 50, band: null })
    if (!this.fine) this.queue.push({ item: 'finish', cost: pixels * 6e-6, band: null })
    this.clear()
  }

  /** Dibuja lo que cabe en `budget` ms. Devuelve si la vista ya está completa. */
  step(scene: Scene, budget: number): boolean {
    const chunks = take(this.queue, budget)
    const meshes: Mesh[] = []
    for (const { item } of chunks) {
      if (item === 'shadows') this.castShadows(scene)
      else if (item === 'relief' || item === 'finish') {
        this.flush(scene, meshes, null)
        if (item === 'relief') this.fill(this.relief, this.gather)
        else this.fill(this.clean, this.smooth)
      } else meshes.push(item)
    }
    this.flush(scene, meshes, chunks[0]?.band ?? null)
    this.gl.setRenderTarget(null)
    this.valid = this.queue.length === 0
    return this.valid
  }

  cancel(): void {
    this.queue = []
  }

  dispose(): void {
    for (const d of [this.depth, this.raw, this.clean, this.relief, this.smooth, this.gather]) d.dispose()
  }

  private flush(scene: Scene, meshes: Mesh[], band: readonly [number, number] | null): void {
    if (!meshes.length) return
    const { raw } = this
    raw.scissorTest = band !== null
    if (band) {
      const from = Math.round(band[0] * raw.height)
      raw.scissor.set(0, from, raw.width, Math.round(band[1] * raw.height) - from)
    }
    this.gl.setRenderTarget(raw)
    // La mesa y el fondo no cuentan en la transparencia: queda el contorno exacto del terrario.
    const c = this.gl.getContext()
    const around = isAround(meshes[0]!)
    if (around) c.colorMask(true, true, true, false)
    renderOnly(this.gl, scene, this.camera, meshes.flatMap((mesh) => current(scene, mesh) ?? []))
    if (around) c.colorMask(true, true, true, true)
    raw.scissorTest = false
    meshes.length = 0
  }

  /** Three hace las sombras al dibujar, con todo lo que esté a la vista de la cámara o no: basta con mirar a otro lado. */
  private castShadows(scene: Scene): void {
    const away = this.camera.clone()
    away.position.y += 500
    away.updateMatrixWorld(true)
    this.gl.setRenderTarget(this.raw)
    this.gl.shadowMap.needsUpdate = true
    this.gl.render(scene, away)
    this.clear()
  }

  private fill(target: WebGLRenderTarget, material: ShaderMaterial): void {
    this.gl.setRenderTarget(target)
    this.full.paint(this.gl, material)
  }

  private clear(): void {
    this.gl.setRenderTarget(this.raw)
    this.gl.clear()
  }
}
