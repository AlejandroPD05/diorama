import {
  FramebufferTexture, LinearFilter, Matrix4, Mesh, NoBlending, OrthographicCamera, type PerspectiveCamera, PlaneGeometry, Quaternion, Scene, ShaderMaterial,
  Vector2, Vector3, Vector4, type WebGLRenderer,
} from 'three'
import { type Limits, overflows, type Seen, type Window, windowOf } from './reprojection'

const VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'
/** La definida, y a su alrededor la de contorno. La unión se difumina para que no se vea un marco. */
const COPY = `
uniform sampler2D tSharp; uniform sampler2D tWide; uniform vec4 uSharp; uniform vec4 uWide; uniform float uAround;
varying vec2 vUv;
void main() {
  vec2 p = vUv * uSharp.xy + uSharp.zw;
  gl_FragColor = texture2D(tSharp, p);
  if (uAround > 0.0) {
    vec2 inside = smoothstep(0.0, 0.03, min(p, 1.0 - p));
    gl_FragColor = mix(texture2D(tWide, vUv * uWide.xy + uWide.zw), gl_FragColor, inside.x * inside.y);
  }
}`

/**
 * Lima los bordes dentados: donde hay contraste, promedia a lo largo del borde (FXAA en su forma breve). El que trae
 * Three hace el triple de lecturas, que aquí paga el procesador, y su compilación da avisos en Windows.
 */
const SMOOTH = `
uniform sampler2D tDiffuse; uniform vec2 resolution;
varying vec2 vUv;
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
void main() {
  vec4 centre = texture2D(tDiffuse, vUv);
  float nw = luma(texture2D(tDiffuse, vUv + vec2(-1.0, 1.0) * resolution).rgb);
  float ne = luma(texture2D(tDiffuse, vUv + vec2(1.0, 1.0) * resolution).rgb);
  float sw = luma(texture2D(tDiffuse, vUv + vec2(-1.0, -1.0) * resolution).rgb);
  float se = luma(texture2D(tDiffuse, vUv + vec2(1.0, -1.0) * resolution).rgb);
  float m = luma(centre.rgb);
  float low = min(m, min(min(nw, ne), min(sw, se)));
  float high = max(m, max(max(nw, ne), max(sw, se)));
  gl_FragColor = centre;
  if (high - low > max(0.04, high * 0.125)) {
    // Perpendicular a la dirección en que cambia la luz.
    vec2 along = vec2((nw + ne) - (sw + se), (nw + sw) - (ne + se));
    float reduce = max((nw + ne + sw + se) * 0.03125, 0.0078125);
    along = clamp(along / (min(abs(along.x), abs(along.y)) + reduce), -4.0, 4.0) * resolution;
    vec4 near = 0.5 * (texture2D(tDiffuse, vUv - along / 6.0) + texture2D(tDiffuse, vUv + along / 6.0));
    vec4 far = 0.5 * near + 0.25 * (texture2D(tDiffuse, vUv - along * 0.5) + texture2D(tDiffuse, vUv + along * 0.5));
    float l = luma(far.rgb);
    gl_FragColor = l < low || l > high ? near : far;
  }
}`

const SHARP: Limits = { closest: 0.5, farthest: 1.7, missing: 0.5 }
/** La de contorno se dibuja con más campo y poca resolución: solo asoma por los bordes y hasta que se define la vista. */
const WIDE: Limits = { closest: 0.2, farthest: 1, missing: 0 }
const WIDE_FIELD = 1.6
const WIDE_RATIO = 0.5
const WHOLE: Window = { scaleX: 1, scaleY: 1, x: 0, y: 0 }

/** Una imagen copiada del lienzo y la vista desde la que se dibujó. */
class Kept {
  texture = new FramebufferTexture(1, 1)
  valid = false
  readonly matrix = new Matrix4()
  readonly turn = new Quaternion()

  copy(gl: WebGLRenderer, width: number, height: number): void {
    const { image } = this.texture
    if (image.width !== width || image.height !== height) {
      this.texture.dispose()
      this.texture = new FramebufferTexture(width, height)
      this.texture.minFilter = this.texture.magFilter = LinearFilter
    }
    gl.copyFramebufferToTexture(this.texture)
  }

  pose(camera: PerspectiveCamera): void {
    this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    camera.getWorldQuaternion(this.turn)
    this.valid = true
  }
}

/**
 * Últimas imágenes dibujadas, guardadas como texturas. Permiten tres cosas que sin tarjeta gráfica no se pueden
 * pagar de otro modo: dibujar a menos resolución y ampliar con suavizado (el navegador amplía a bloques), limar los
 * bordes y, al acercar o desplazar la vista, mover la imagen en vez de volver a dibujar el terrario.
 *
 * Se dibuja en una esquina del lienzo y se copia de ahí. En una textura intermedia, Three se saltaría la conversión
 * final de color, y los cristales se mezclarían de otra forma.
 */
export class LightImage {
  private readonly gl: WebGLRenderer
  private readonly sharp = new Kept()
  private readonly wide = new Kept()
  private readonly scene = new Scene()
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly geometry = new PlaneGeometry(2, 2)
  private readonly uniforms = {
    tSharp: { value: this.sharp.texture }, tWide: { value: this.wide.texture },
    uSharp: { value: new Vector4() }, uWide: { value: new Vector4() }, uAround: { value: 0 },
  }
  private readonly copy = new ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: COPY, depthTest: false, depthWrite: false, blending: NoBlending })
  private readonly smoothing = { tDiffuse: { value: this.sharp.texture }, resolution: { value: new Vector2() } }
  private readonly smooth = new ShaderMaterial({
    uniforms: this.smoothing, vertexShader: VERTEX, fragmentShader: SMOOTH, depthTest: false, depthWrite: false, blending: NoBlending,
  })
  private readonly quad = new Mesh(this.geometry, this.copy)
  private readonly size = new Vector2()

  constructor(gl: WebGLRenderer) {
    this.gl = gl
    this.quad.frustumCulled = false
    this.scene.add(this.quad)
  }

  /** Dibuja el terrario a `ratio` píxeles por píxel de pantalla, con los bordes limados. Solo la definida sirve para `follow`. */
  draw(scene: Scene, camera: PerspectiveCamera, ratio: number, fine: boolean): void {
    const whole = this.render(this.sharp, scene, camera, ratio)
    this.sharp.valid = fine
    this.wide.valid = false
    this.place(WHOLE, null)
    // A tamaño completo ya está en el lienzo.
    if (!whole) this.repeat()
  }

  /** Vuelve a poner en el lienzo lo último que se vio, en su sitio. */
  repeat(): void {
    this.uniforms.tSharp.value = this.sharp.texture
    this.uniforms.tWide.value = this.wide.texture
    this.paint(this.copy)
  }

  /** Las imágenes guardadas dejan de servir. */
  forget(): void {
    this.sharp.valid = this.wide.valid = false
  }

  /** Qué parte de cada imagen se ve: la definida y, si no llega a los bordes, la de contorno detrás. */
  private place(sharp: Window, wide: Window | null): void {
    const { uSharp, uWide, uAround } = this.uniforms
    uSharp.value.set(sharp.scaleX, sharp.scaleY, sharp.x, sharp.y)
    if (wide) uWide.value.set(wide.scaleX, wide.scaleY, wide.x, wide.y)
    uAround.value = wide ? 1 : 0
  }

  /** Recoloca la imagen definida si la cámara se ha acercado, alejado o desplazado sin girar. */
  follow(scene: Scene, camera: PerspectiveCamera, target: Vector3): 'followed' | 'far' | 'turned' {
    camera.getWorldQuaternion(turn)
    if (!this.sharp.valid || this.sharp.turn.angleTo(turn) > 1e-3) return 'turned'
    // Dos puntos del plano que pasa por el centro del terrario: es exacto a esa distancia y se desvía poco delante y detrás.
    corner.set(1, 1, 0).applyQuaternion(turn).add(target)
    const now = seen(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), target)
    const sharp = windowOf(seen(this.sharp.matrix, target), now, SHARP)
    if (!sharp) return 'far'
    if (!overflows(sharp)) {
      this.place(sharp, null)
      this.repeat()
      return 'followed'
    }
    const around = () => (this.wide.valid ? windowOf(seen(this.wide.matrix, target), now, WIDE) : null)
    let wide = around()
    if (!wide) {
      const { zoom } = camera
      camera.zoom = zoom / WIDE_FIELD
      camera.updateProjectionMatrix()
      this.render(this.wide, scene, camera, WIDE_RATIO)
      camera.zoom = zoom
      camera.updateProjectionMatrix()
      wide = around()
    }
    this.place(sharp, wide)
    this.repeat()
    return 'followed'
  }

  dispose(): void {
    this.sharp.texture.dispose()
    this.wide.texture.dispose()
    this.copy.dispose()
    this.smooth.dispose()
    this.geometry.dispose()
  }

  /** Dibuja, lima y guarda. Devuelve si ha ocupado el lienzo entero. */
  private render(kept: Kept, scene: Scene, camera: PerspectiveCamera, ratio: number): boolean {
    const { gl, size } = this
    gl.getDrawingBufferSize(size)
    const k = Math.min(1, ratio / gl.getPixelRatio())
    const width = Math.max(1, Math.round(size.x * k))
    const height = Math.max(1, Math.round(size.y * k))
    this.region(width, height)
    gl.render(scene, camera)
    kept.copy(gl, width, height)
    kept.pose(camera)
    this.smoothing.tDiffuse.value = kept.texture
    this.smoothing.resolution.value.set(1 / width, 1 / height)
    this.paint(this.smooth)
    kept.copy(gl, width, height)
    this.region(size.x, size.y)
    return k === 1
  }

  /** Limita el dibujo a una esquina del lienzo, en píxeles. */
  private region(width: number, height: number): void {
    const ratio = this.gl.getPixelRatio()
    // Three deshace la división y a veces trunca: sin el margen se perdería la última línea.
    const w = (width + 0.01) / ratio
    const h = (height + 0.01) / ratio
    this.gl.setViewport(0, 0, w, h)
    this.gl.setScissor(0, 0, w, h)
    this.gl.setScissorTest(width < this.size.x || height < this.size.y)
  }

  private paint(material: ShaderMaterial): void {
    this.quad.material = material
    this.gl.render(this.scene, this.camera)
  }
}

const turn = new Quaternion()
const matrix = new Matrix4()
const corner = new Vector3()
const seen = (m: Matrix4, target: Vector3): Seen => ({ a: target.clone().applyMatrix4(m), b: corner.clone().applyMatrix4(m) })
