import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { BackSide, CircleGeometry, Color, type Mesh, MeshStandardMaterial, ShaderChunk, ShaderMaterial, SphereGeometry } from 'three'
import type { GetEco } from '../contracts'
import { detail } from '../shared/detail'
import { NOISE_GLSL } from '../shared/noise'
import { stage, STUDIO_GLSL, studio } from '../shared/studio'

export type BackdropTheme = 'light' | 'dark'

const TABLE_RADIUS = 11
/** Parte de la mesa que se guarda en una textura; más allá solo se ve el fondo. */
export const TABLE_BAKE_REACH = 9

/** Fondo de ciclorama: el mismo cálculo colorea la bóveda y el borde de la mesa, y así no hay costura. */
export const CYCLORAMA_GLSL = /* glsl */ `
uniform float uDark;
vec3 cyclorama(vec3 d, vec2 screen) {
  vec3 lightTone = mix(vec3(0.90, 0.835, 0.745), vec3(0.99, 0.955, 0.895), smoothstep(-0.35, 0.55, d.y));
  vec3 darkTone = mix(vec3(0.036, 0.045, 0.039), vec3(0.078, 0.095, 0.083), smoothstep(-0.4, 0.5, d.y));
  vec3 tone = mix(lightTone, darkTone, uDark);
  float glow = smoothstep(-0.7, 1.0, dot(normalize(d.xz + 1e-4), vec2(-0.819, 0.574)));
  tone *= mix(0.86, 1.1, glow);
  // La luz del estudio tiñe y atenúa el fondo; de noche queda el azul de la ventana.
  vec3 lit = uAmbient * mix(1.28, 1.7, uDark);
  lit *= mix(mix(0.72, 1.35, uDark), 1.0, smoothstep(0.17, 0.45, uAmbient.g));
  float vig = 1.0 - 0.26 * smoothstep(0.4, 1.4, length(screen));
  return tone * lit * vig;
}
`

function createSkyMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: { ...studio, uDark: stage.uDark },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      varying vec4 vClip;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
        gl_Position = p.xyww;
        gl_Position.z *= 0.99999;
        vClip = gl_Position;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      varying vec4 vClip;
      ${STUDIO_GLSL}
      ${CYCLORAMA_GLSL}
      ${NOISE_GLSL}
      void main() {
        vec3 c = cyclorama(normalize(vDir), vClip.xy / vClip.w);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb += (dnHash21(gl_FragCoord.xy) - 0.5) / 255.0;
      }`,
  })
}

/** Lecturas de la penumbra de la mesa y capas de la veta. */
const tableQuality = () => (detail.light ? '#define TABLE_TAPS 6\n#define grain dnNoise2\n' : '#define TABLE_TAPS 18\n#define grain dnFbm2\n')

const TABLE_SHADOW_GLSL = /* glsl */ `
#if defined( USE_SHADOWMAP ) && defined( SHADOWMAP_TYPE_PCF )
float tableShadow(sampler2DShadow map, vec2 size, float strength, float bias, float radius, vec4 coord) {
  vec3 c = coord.xyz / coord.w;
  c.z += bias;
  float phi = interleavedGradientNoise(gl_FragCoord.xy) * 6.2831853;
  float lit = 0.0;
  for (int i = 0; i < TABLE_TAPS; i++) lit += textureLod(map, vec3(c.xy + vogelDiskSample(i, TABLE_TAPS, phi) * 0.021, c.z), 0.0);
  bool inside = all(greaterThanEqual(c.xy, vec2(0.0))) && all(lessThanEqual(c.xyz, vec3(1.0)));
  return inside ? mix(1.0, lit / float(TABLE_TAPS), strength) : 1.0;
}
#else
#define tableShadow getShadow
#endif
`

/** Funde la mesa con el fondo a lo lejos y le pone la viñeta. */
export const TABLE_EDGE_GLSL = /* glsl */ `
  float fadeR = smoothstep(3.0, 9.0, length(vTablePos.xz));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, cyclorama(normalize(vTablePos - cameraPosition), vTableClip.xy / vTableClip.w), fadeR);
  gl_FragColor.rgb *= mix(1.0 - 0.3 * smoothstep(0.45, 1.3, length(vTableClip.xy / vTableClip.w)), 1.0, fadeR);
  gl_FragColor.a = 1.0 - smoothstep(8.0, 10.6, length(vTablePos.xz));
`

function createTableMaterial(): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color: new Color(1, 1, 1), roughness: 0.62, metalness: 0, transparent: true })
  // La mesa es la que delata la dureza de la sombra: penumbra ancha propia, con muchas más muestras.
  const softLights = ShaderChunk.lights_fragment_begin.replace(
    /getShadow\( directionalShadowMap/g, 'tableShadow( directionalShadowMap')
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uDark: stage.uDark, uFlatten: stage.uFlatten, uFootprint: stage.uFootprint, uAmbient: studio.uAmbient,
    })
    shader.vertexShader = `#define BAKE_REACH ${TABLE_BAKE_REACH.toFixed(1)}\n` + shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uFlatten;\nvarying vec3 vTablePos;\nvarying vec4 vTableClip;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvTablePos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvTableClip = gl_Position;\nif (uFlatten > 0.5) gl_Position = vec4(vTablePos.xz * vec2(1.0, -1.0) / BAKE_REACH, 0.0, 1.0);')
    shader.fragmentShader = tableQuality() + shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vTablePos;
        varying vec4 vTableClip;
        uniform float uFlatten;
        uniform vec4 uFootprint;
        uniform vec3 uAmbient;
        ${NOISE_GLSL}
        ${CYCLORAMA_GLSL}
        float footprintDistance(vec2 p) {
          vec2 q = abs(p) - uFootprint.xy + 0.08;
          float box = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.08;
          return mix(box, length(p) - uFootprint.x, uFootprint.z);
        }`)
      .replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>\n${TABLE_SHADOW_GLSL}`)
      .replace('#include <lights_fragment_begin>', softLights)
      .replace('#include <color_fragment>', /* glsl */ `
        // Tablero de madera: tablas anchas a lo largo de x con veta alargada.
        float plank = vTablePos.z / 1.9 + 0.37;
        float plankId = floor(plank);
        float distFade = 1.0 - smoothstep(2.0, 5.5, length(vTablePos.xz));
        float seam = mix(1.0, smoothstep(0.0, 0.005 + 1.2 * fwidth(plank), abs(fract(plank + 0.5) - 0.5)), distFade);
        vec2 gp = vec2(vTablePos.x * 0.32 + plankId * 7.3, vTablePos.z * 2.6 + plankId * 3.1);
        float warp = grain(gp * vec2(1.0, 0.55));
        float rings = 0.5 + 0.5 * sin((gp.y * 1.1 + warp * 5.5) * 6.2831);
        float fine = grain(vec2(vTablePos.x * 2.2 + plankId * 5.0, vTablePos.z * 58.0));
        float pores = smoothstep(0.66, 0.8, dnNoise2(vec2(vTablePos.x * 5.0, vTablePos.z * 95.0) + plankId * 11.0));
        float veins = (rings * 0.34 + fine * 0.42 - 0.38) * mix(0.15, 1.0, distFade);
        vec3 woodLight = mix(vec3(0.52, 0.445, 0.355), vec3(0.72, 0.645, 0.545), 0.55 + veins);
        vec3 woodDark = mix(vec3(0.030, 0.028, 0.022), vec3(0.075, 0.066, 0.052), 0.5 + veins);
        vec3 wood = mix(woodLight, woodDark, uDark);
        wood *= 0.95 + 0.1 * dnHash21(vec2(plankId, 3.0));
        wood *= 1.0 - 0.1 * pores * distFade;
        wood *= mix(0.7, 1.0, seam);
        wood *= mix(mix(0.55, 1.4, uDark), 1.0, smoothstep(0.17, 0.45, uAmbient.g));
        // Oclusión de contacto bajo el recipiente.
        float fd = footprintDistance(vTablePos.xz);
        wood *= 1.0 - 0.72 * exp(-max(fd, 0.0) * 9.0) - 0.2 * exp(-max(fd, 0.0) * 1.6);
        diffuseColor.rgb = wood;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + veins * 0.18, 0.3, 1.0);')
      .replace('#include <opaque_fragment>', /* glsl */ `
        #include <opaque_fragment>
        if (uFlatten < 0.5) {${TABLE_EDGE_GLSL}}`)
  }
  return m
}

export interface BackdropProps {
  /** Se acepta por uniformidad con el resto de la escena; la hora llega por los uniformes del estudio. */
  getEco?: GetEco
  theme: BackdropTheme
}

/** Escenario de estudio: mesa que recibe la sombra y ciclorama con viñeta, sin horizonte visible. */
export function Backdrop({ theme }: BackdropProps) {
  const table = useRef<Mesh>(null)
  const parts = useMemo(() => ({
    skyGeometry: new SphereGeometry(5, 32, 16),
    skyMaterial: createSkyMaterial(),
    tableGeometry: new CircleGeometry(TABLE_RADIUS, 72).rotateX(-Math.PI / 2),
    tableMaterial: createTableMaterial(),
  }), [])
  useEffect(() => () => {
    for (const p of Object.values(parts)) p.dispose()
  }, [parts])

  useFrame((_, delta) => {
    const goal = theme === 'dark' ? 1 : 0
    easeStage(goal, table.current?.userData.ready ? 1 - Math.exp(-Math.min(delta, 0.1) / 0.25) : 1)
    if (table.current) {
      table.current.userData.ready = true
      table.current.position.y = stage.uFloorY.value
    }
  }, -2)

  return (
    <>
      <mesh name="sky" geometry={parts.skyGeometry} material={parts.skyMaterial} frustumCulled={false} renderOrder={-10} raycast={noRaycast} />
      <mesh ref={table} name="table" geometry={parts.tableGeometry} material={parts.tableMaterial} receiveShadow raycast={noRaycast} />
    </>
  )
}

const noRaycast = () => undefined

function easeStage(goal: number, k: number): void {
  stage.uDark.value += (goal - stage.uDark.value) * k
}
