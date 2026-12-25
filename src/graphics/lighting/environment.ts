import {
  BackSide, Mesh, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry,
  type RenderTarget, type Scene as SceneType, type WebGLRenderer,
} from 'three'
import { pace } from '../pace/signal'
import { detail } from '../shared/detail'
import { STUDIO_GLSL, studio } from '../shared/studio'

const luma = (c: { r: number; g: number; b: number }) => c.r * 0.3 + c.g * 0.59 + c.b * 0.11

/** Segundos entre horneados. Sin tarjeta gráfica cada uno detiene la página un buen rato. */
const INTERVAL = 0.25
const LIGHT_INTERVAL = 5

/**
 * Mapa de entorno del estudio. Hornearlo cuesta poco pero no es gratis, así que se rehace solo cuando
 * la luz ha cambiado de forma apreciable y como mucho unas cuatro veces por segundo; entre medias la
 * intensidad se corrige de forma continua.
 */
export class StudioEnvironment {
  private readonly pmrem: PMREMGenerator
  private readonly scene = new Scene()
  private readonly geometry = new SphereGeometry(10, 32, 16)
  private readonly material: ShaderMaterial
  private target: RenderTarget | null = null
  private baked: number[] = []
  private bakedLuma = 1
  private lastBake = -Infinity

  constructor(gl: WebGLRenderer) {
    this.pmrem = new PMREMGenerator(gl)
    this.material = new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      uniforms: { ...studio },
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vDir;\n${STUDIO_GLSL}\nvoid main() { gl_FragColor = vec4(studioRadiance(normalize(vDir), 0.06), 1.0); }`,
    })
    this.scene.add(new Mesh(this.geometry, this.material))
  }

  update(scene: SceneType, now: number, intensity: number): void {
    const key = [studio.uWindow.value, studio.uRoom.value, studio.uFloor.value].flatMap((c) => [c.r, c.g, c.b])
    const level = luma(studio.uWindow.value) * 0.12 + luma(studio.uRoom.value)
    const drift = this.baked.length
      ? key.reduce((m, v, i) => Math.max(m, Math.abs(v - this.baked[i]!) / (Math.abs(this.baked[i]!) + 0.05)), 0)
      : Infinity
    const wait = detail.light && this.target ? (pace.moving ? Infinity : LIGHT_INTERVAL) : INTERVAL
    if (drift > 0.02 && now - this.lastBake > wait) {
      const next = this.pmrem.fromScene(this.scene, 0, 0.1, 100, { size: 128 })
      this.target?.dispose()
      this.target = next
      this.baked = key
      this.bakedLuma = level
      this.lastBake = now
    }
    if (this.target && scene.environment !== this.target.texture) scene.environment = this.target.texture
    scene.environmentIntensity = intensity * (level / Math.max(1e-4, this.bakedLuma))
  }

  dispose(scene: SceneType): void {
    if (this.target && scene.environment === this.target.texture) scene.environment = null
    this.target?.dispose()
    this.target = null
    this.baked = []
    this.lastBake = -Infinity
    this.pmrem.dispose()
    this.geometry.dispose()
    this.material.dispose()
  }
}
