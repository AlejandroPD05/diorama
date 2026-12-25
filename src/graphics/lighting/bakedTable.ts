import { EqualStencilFunc, ShaderMaterial, type Texture } from 'three'
import { stage, STUDIO_GLSL, studio } from '../shared/studio'
import { CYCLORAMA_GLSL, TABLE_BAKE_REACH, TABLE_EDGE_GLSL } from './Backdrop'

/** La mesa a partir de su textura: mismo aspecto, salvo que el brillo es el de cuando se guardó. */
export function createBakedTableMaterial(texture: Texture): ShaderMaterial {
  return new ShaderMaterial({
    // Opaca y solo donde no hay nada: el borde ya tiene el color del fondo.
    stencilWrite: true, stencilFunc: EqualStencilFunc, stencilRef: 0,
    uniforms: { ...studio, uDark: stage.uDark, tTable: { value: texture } },
    vertexShader: /* glsl */ `
      varying vec3 vTablePos;
      varying vec4 vTableClip;
      void main() {
        vTablePos = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = vTableClip = projectionMatrix * viewMatrix * vec4(vTablePos, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tTable;
      varying vec3 vTablePos;
      varying vec4 vTableClip;
      ${STUDIO_GLSL}
      ${CYCLORAMA_GLSL}
      void main() {
        gl_FragColor = texture2D(tTable, vTablePos.xz * vec2(1.0, -1.0) / ${(2 * TABLE_BAKE_REACH).toFixed(1)} + 0.5);
        ${TABLE_EDGE_GLSL}
        gl_FragColor.a = 1.0;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
}
