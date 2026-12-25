import {
  AlwaysDepth, BufferGeometry, Color, Float32BufferAttribute, GreaterEqualStencilFunc, Matrix4, NoBlending, NormalBlending, type PerspectiveCamera, ReplaceStencilOp, ShaderMaterial, Vector2, type WebGLRenderer, type WebGLRenderTarget,
} from 'three'
import { clamp } from '@/core/math'
import { studio } from '../shared/studio'
import { FULL_SCREEN_VERTEX, type FullScreen } from './FullScreen'
import type { KeyView } from './KeyView'
import { SMOOTH_GLSL } from './smooth'

const VERTEX = /* glsl */ `
precision highp sampler2D;
uniform sampler2D tDepths; uniform mat4 uMove; uniform vec2 uGrid;
varying vec2 vUv; varying float vAway;
void main() {
  vUv = position.xy;
  float depth = texture2D(tDepths, (floor(min(position.xy * uGrid, uGrid - 1.0)) + 0.5) / uGrid).r;
  vAway = step(1.0, depth);
  vec4 p = uMove * vec4(vec3(position.xy, depth) * 2.0 - 1.0, 1.0);
  // Sin la división, cada casilla se deformaría por dentro aunque la vista fuese la misma. Lo que queda detrás se descarta.
  gl_Position = p.w > 0.0 ? vec4(p.xyz / p.w, 1.0) : vec4(0.0, 0.0, 2.0, 1.0);
}`

/** La luz de ahora frente a la de una vista guardada, en la escala de sus colores, que ya no es lineal. */
const relit = (now: number, then: number) => clamp((now / Math.max(then, 0.01)) ** (1 / 2.2), 0.35, 1.8)

/** Área que conserva, como poco, lo que se da por bueno. */
const TORN = 0.3

const FRAGMENT = `
uniform sampler2D tColor; uniform vec2 uSize; uniform float uScale; uniform float uTear; uniform float uWhole; uniform vec3 uLight; uniform vec2 uSoft;
varying vec2 vUv; varying float vAway;
void main() {
  // Cuánta imagen cabe en este píxel. Donde se ha estirado mucho es que falta algo que desde allí no se veía.
  vec2 across = dFdx(vUv) * uSize; vec2 up = dFdy(vUv) * uSize;
  bool torn = abs(across.x * up.y - across.y * up.x) < uScale * ${TORN.toFixed(2)};
  if (torn && (uTear > 0.5 || vAway > 0.0)) discard;
  gl_FragColor = texture2D(tColor, vUv);
  // De una imagen con más resolución que la pantalla hay que promediar varios puntos: con uno solo, lo fino parpadea al moverse.
  if (uSoft.x > 0.0) {
    vec4 other = texture2D(tColor, vUv + uSoft * vec2(1.0, -1.0)) + texture2D(tColor, vUv - uSoft * vec2(1.0, -1.0));
    gl_FragColor = 0.25 * (texture2D(tColor, vUv + uSoft) + texture2D(tColor, vUv - uSoft) + other);
  }
  // La transparencia dice dónde acaba el terrario. En las que no llevan mesa y fondo, el color viene ya multiplicado.
  if (gl_FragColor.a < 0.5) discard;
  if (uWhole < 0.5) gl_FragColor.rgb /= gl_FragColor.a;
  gl_FragColor = vec4(gl_FragColor.rgb * uLight, 1.0);
}`

/** Malla de casillas de 0 a 1, con un vértice en el centro de cada una y otro en cada borde. */
function grid(columns: number, rows: number): BufferGeometry {
  const line = (n: number) => [0, ...Array.from({ length: n }, (_, i) => (i + 0.5) / n), 1]
  const xs = line(columns)
  const ys = line(rows)
  const w = xs.length
  const index: number[] = []
  for (let j = 0; j + 1 < ys.length; j++) {
    for (let i = 0; i + 1 < w; i++) {
      const a = j * w + i
      index.push(a, a + 1, a + w, a + 1, a + w + 1, a + w)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(ys.flatMap((y) => xs.flatMap((x) => [x, y, 0])), 3))
  g.setIndex(index)
  return g
}

/** Mira una vista guardada desde otra posición: levanta su imagen según el relieve y la vuelve a proyectar. */
export class Relief {
  private readonly gl: WebGLRenderer
  private readonly full: FullScreen
  private readonly material = new ShaderMaterial({
    uniforms: { tColor: { value: null }, tDepths: { value: null }, uMove: { value: new Matrix4() }, uGrid: { value: new Vector2() }, uSize: { value: new Vector2() }, uScale: { value: 1 }, uTear: { value: 0 }, uWhole: { value: 0 }, uLight: { value: new Color() }, uSoft: { value: new Vector2() } },
    vertexShader: VERTEX, fragmentShader: FRAGMENT, blending: NoBlending,
    stencilWrite: true, stencilFunc: GreaterEqualStencilFunc, stencilZPass: ReplaceStencilOp,
  })
  private readonly plain = new ShaderMaterial({
    uniforms: { tDiffuse: { value: null } }, vertexShader: FULL_SCREEN_VERTEX, blending: NoBlending, depthTest: false, depthWrite: false,
    fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(tDiffuse, vUv).rgb, 1.0); }',
  })
  private readonly smooth = new ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, resolution: { value: new Vector2() } },
    vertexShader: FULL_SCREEN_VERTEX, fragmentShader: SMOOTH_GLSL, blending: NoBlending, depthTest: false, depthWrite: false,
  })
  private readonly still = new ShaderMaterial({
    uniforms: { tColor: { value: null }, tDepth: { value: null }, uAlpha: { value: 1 } }, vertexShader: FULL_SCREEN_VERTEX, blending: NoBlending, depthFunc: AlwaysDepth,
    fragmentShader: `
      precision highp sampler2D;
      uniform sampler2D tColor; uniform sampler2D tDepth; uniform float uAlpha; varying vec2 vUv;
      void main() { gl_FragColor = vec4(texture2D(tColor, vUv).rgb, uAlpha); gl_FragDepth = texture2D(tDepth, vUv).r; }`,
  })
  private readonly meshes = new Map<string, BufferGeometry>()

  constructor(gl: WebGLRenderer, full: FullScreen) {
    this.gl = gl
    this.full = full
  }

  /** Una imagen tal cual o, si tiene el tamaño del lienzo, con los bordes suavizados. */
  copy(image: WebGLRenderTarget, smooth: boolean): void {
    const m = smooth ? this.smooth : this.plain
    m.uniforms.tDiffuse!.value = image.texture
    if (smooth) m.uniforms.resolution!.value.set(1 / image.width, 1 / image.height)
    this.full.paint(this.gl, m)
  }

  /** La vista mirada desde donde se dibujó, con su profundidad exacta: lo que venga después queda detrás o delante. Con `alpha`, por encima de otra. */
  exact(key: KeyView, alpha = 1): void {
    this.still.uniforms.uAlpha!.value = alpha
    this.still.blending = alpha < 1 ? NormalBlending : NoBlending
    this.still.uniforms.tColor!.value = key.color
    this.still.uniforms.tDepth!.value = key.depthMap
    this.full.paint(this.gl, this.still)
  }

  /**
   * Pinta el terrario donde no haya nada de una capa superior: así ningún píxel se calcula dos veces. Con `tear`, deja
   * sin pintar lo que falta en la vista, para que lo ponga la siguiente.
   */
  draw(key: KeyView, camera: PerspectiveCamera, layer: number, tear: boolean): void {
    this.material.stencilRef = layer
    const u = this.material.uniforms
    u.tColor!.value = key.color
    u.tDepths!.value = key.depths
    u.uGrid!.value.set(key.columns, key.rows)
    u.uSize!.value.set(key.width, key.height)
    if (key.ratio > 1) u.uSoft!.value.set(1 / key.width, 1 / key.height)
    else u.uSoft!.value.set(0, 0)
    // Al acercarse, toda la imagen se estira por igual: eso no es una rotura.
    const closer = camera.position.length() / Math.max(0.1, key.camera.position.length())
    u.uScale!.value = (key.ratio * Math.min(1, closer)) ** 2
    u.uTear!.value = tear ? 1 : 0
    u.uWhole!.value = key.whole ? 1 : 0
    // Con el tiempo acelerado la vista puede ser de otra hora: se tiñe para que no desentone con lo que va en vivo.
    const { r, g, b } = studio.uAmbient.value
    u.uLight!.value.setRGB(relit(r, key.light.r), relit(g, key.light.g), relit(b, key.light.b))
    move.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(key.camera.matrixWorld).multiply(key.camera.projectionMatrixInverse)
    u.uMove!.value.copy(move)
    this.full.paint(this.gl, this.material, this.mesh(key.columns, key.rows))
  }

  dispose(): void {
    this.material.dispose()
    this.plain.dispose()
    this.smooth.dispose()
    this.still.dispose()
    for (const g of this.meshes.values()) g.dispose()
  }

  private mesh(columns: number, rows: number): BufferGeometry {
    const id = `${columns}x${rows}`
    let g = this.meshes.get(id)
    if (!g) {
      // La resolución cambia poco a poco: basta con recordar las últimas.
      if (this.meshes.size > 5) {
        const [oldest, geometry] = this.meshes.entries().next().value!
        geometry.dispose()
        this.meshes.delete(oldest)
      }
      this.meshes.set(id, (g = grid(columns, rows)))
    }
    return g
  }
}

const move = new Matrix4()
