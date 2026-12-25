import {
  BackSide, Color, HalfFloatType, LinearMipmapLinearFilter, Mesh, NoBlending, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, WebGLCubeRenderTarget,
  type Scene as SceneType, type WebGLRenderer,
} from 'three'
import { FULL_SCREEN_VERTEX, FullScreen } from '../pace/FullScreen'
import { STUDIO_GLSL, studio } from '../shared/studio'

/** Cambio de la luz, relativo, a partir del cual se rehacen los reflejos. */
const NOTICEABLE = 0.004

/**
 * Mapa de entorno del estudio. Difuminar los reflejos para cada rugosidad es caro: sin tarjeta gráfica detiene la
 * página casi un segundo. Pero la luz del estudio es la suma de tres colores (suelo, sala y ventana), y difuminar
 * conserva las sumas: se hornea una sola vez cuánto aporta cada uno y, al cambiar la luz, solo se vuelven a sumar.
 */
export class StudioEnvironment {
  private readonly gl: WebGLRenderer
  private readonly full = new FullScreen()
  private shares: WebGLCubeRenderTarget | null = null
  private lit: WebGLCubeRenderTarget | null = null
  private last: number[] = []
  private readonly mix = new ShaderMaterial({
    uniforms: { tShares: { value: null }, uFace: { value: 0 }, uLevel: { value: 0 }, uFloor: studio.uFloor, uRoom: studio.uRoom, uWindow: studio.uWindow },
    vertexShader: FULL_SCREEN_VERTEX,
    fragmentShader: `
      uniform samplerCube tShares; uniform int uFace; uniform float uLevel; uniform vec3 uFloor; uniform vec3 uRoom; uniform vec3 uWindow;
      varying vec2 vUv;
      void main() {
        // Dirección del mismo texel en el cubo de origen, según el convenio de OpenGL.
        vec2 p = vUv * 2.0 - 1.0;
        vec3 d = uFace == 0 ? vec3(1.0, -p.y, -p.x) : uFace == 1 ? vec3(-1.0, -p.y, p.x) : uFace == 2 ? vec3(p.x, 1.0, p.y)
          : uFace == 3 ? vec3(p.x, -1.0, -p.y) : uFace == 4 ? vec3(p, 1.0) * vec3(1.0, -1.0, 1.0) : vec3(-p, -1.0);
        vec3 s = textureLod(tShares, d, uLevel).rgb;
        gl_FragColor = vec4(uFloor * s.r + uRoom * s.g + uWindow * s.b, 1.0);
      }`,
    blending: NoBlending, depthTest: false, depthWrite: false,
  })

  constructor(gl: WebGLRenderer) {
    this.gl = gl
    gl.domElement.addEventListener('webglcontextrestored', this.forget)
  }

  update(scene: SceneType, intensity: number): void {
    if (!this.shares) this.bake()
    const now = [studio.uWindow.value, studio.uRoom.value, studio.uFloor.value].flatMap((c) => [c.r, c.g, c.b])
    if (!this.last.length || now.some((v, i) => Math.abs(v - this.last[i]!) > NOTICEABLE * (Math.abs(this.last[i]!) + 0.05))) {
      this.last = now
      this.mix.uniforms.tShares!.value = this.shares!.texture
      for (let level = 0; level < this.lit!.texture.mipmaps!.length; level++) {
        const size = this.lit!.width >> level
        this.lit!.viewport.set(0, 0, size, size)
        for (let face = 0; face < 6; face++) {
          this.mix.uniforms.uFace!.value = face
          this.mix.uniforms.uLevel!.value = level
          this.gl.setRenderTarget(this.lit, face, level)
          this.full.paint(this.gl, this.mix)
        }
      }
      this.gl.setRenderTarget(null)
    }
    scene.environment = this.lit!.texture
    scene.environmentIntensity = intensity
  }

  dispose(scene: SceneType): void {
    if (this.lit && scene.environment === this.lit.texture) scene.environment = null
    this.gl.domElement.removeEventListener('webglcontextrestored', this.forget)
    this.forget()
    this.mix.dispose()
    this.full.dispose()
  }

  /** Lo que aporta cada color, uno por canal. */
  private bake(): void {
    const geometry = new SphereGeometry(10, 32, 16)
    const material = new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      uniforms: { ...studio, uFloor: { value: new Color(1, 0, 0) }, uRoom: { value: new Color(0, 1, 0) }, uWindow: { value: new Color(0, 0, 1) } },
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vDir;\n${STUDIO_GLSL}\nvoid main() { gl_FragColor = vec4(studioRadiance(normalize(vDir), 0.06), 1.0); }`,
    })
    const pmrem = new PMREMGenerator(this.gl)
    const room = new Scene()
    room.add(new Mesh(geometry, material))
    const shares = pmrem.fromScene(room, 0, 0.1, 100, { size: 128 }) as WebGLCubeRenderTarget
    // Otro igual para el resultado. Con `isPMREMTexture`, Three sabe que ya está difuminado.
    const lit = new WebGLCubeRenderTarget(shares.width, { type: HalfFloatType, minFilter: LinearMipmapLinearFilter, generateMipmaps: false, depthBuffer: false })
    Object.assign(lit.texture, { mipmaps: shares.texture.mipmaps!.map(({ width, height }) => ({ width, height })), isPMREMTexture: true, name: 'PMREM' })
    this.shares = shares
    this.lit = lit
    pmrem.dispose()
    geometry.dispose()
    material.dispose()
  }

  private readonly forget = () => {
    this.shares?.dispose()
    this.lit?.dispose()
    this.shares = this.lit = null
    this.last = []
  }
}
