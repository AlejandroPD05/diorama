import { BufferGeometry, Float32BufferAttribute, type Material, Mesh, OrthographicCamera, Scene, type WebGLRenderer } from 'three'

export const FULL_SCREEN_VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'

/** Aplica un material a toda la textura o el lienzo activos, o a la malla que se le dé. */
export class FullScreen {
  private readonly triangle = new BufferGeometry()
  private readonly mesh = new Mesh(this.triangle)
  private readonly scene = new Scene()
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)

  constructor() {
    this.triangle.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
    this.triangle.setAttribute('uv', new Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2))
    this.mesh.frustumCulled = false
    this.scene.add(this.mesh)
  }

  paint(gl: WebGLRenderer, material: Material, geometry: BufferGeometry = this.triangle): void {
    this.mesh.geometry = geometry
    this.mesh.material = material
    gl.render(this.scene, this.camera)
  }

  dispose(): void {
    this.triangle.dispose()
  }
}
