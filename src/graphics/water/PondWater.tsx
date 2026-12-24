import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { BufferAttribute, BufferGeometry, CustomBlending, type IUniform, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial } from 'three'
import type { DioramaDesign, WaterElement } from '@/domain/types'
import type { EcoState } from '@/ecology/types'
import { RENDER_ORDER, type GetEco } from '../contracts'
import { GLASS_OUTPUT_GLSL } from '../shared/blend'
import { NOISE_GLSL } from '../shared/noise'
import { STUDIO_GLSL, studio } from '../shared/studio'
import { smoothSurface, type GroundDesign } from '../terrain/terrainGeometry'
import { pondCapacity, pondFill, pondFilm, pondLevel, pondShape, type PondShape } from './pond'

export interface PondWaterProps {
  element: WaterElement
  design: DioramaDesign
  getEco: GetEco
}

const RINGS = 22
const SECTORS = 56
/** El agua se prolonga algo más allá del radio nominal; el relieve recorta la orilla. */
const REACH = 1.3

/** Disco en coordenadas de mundo; cada vértice guarda la cota del suelo y su distancia relativa al centro. */
function buildWater(design: GroundDesign, shape: PondShape): BufferGeometry {
  const count = 1 + RINGS * SECTORS
  const position = new Float32Array(count * 3)
  const ground = new Float32Array(count * 2)
  const index: number[] = []
  const put = (k: number, x: number, z: number, r: number) => {
    position.set([x, 0, z], k * 3)
    ground.set([smoothSurface(design, x, z), r], k * 2)
  }
  put(0, shape.x, shape.z, 0)
  for (let r = 1; r <= RINGS; r++) {
    for (let s = 0; s < SECTORS; s++) {
      const a = (s / SECTORS) * Math.PI * 2
      const t = (r / RINGS) * REACH
      const k = 1 + (r - 1) * SECTORS + s
      const k1 = 1 + (r - 1) * SECTORS + ((s + 1) % SECTORS)
      put(k, shape.x + Math.sin(a) * t * shape.radius, shape.z + Math.cos(a) * t * shape.radius, t)
      if (r === 1) index.push(0, k, k1)
      else index.push(k, k1, k - SECTORS, k1, k1 - SECTORS, k - SECTORS)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(position, 3))
  g.setAttribute('aGround', new BufferAttribute(ground, 2))
  g.setIndex(index)
  return g
}

type WaterUniforms = Record<'uLevel' | 'uFilm' | 'uFill', IUniform<number>>

function createWaterMaterial(uniforms: WaterUniforms): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    premultipliedAlpha: true,
    uniforms: { ...studio, ...uniforms },
    vertexShader: /* glsl */ `
      attribute vec2 aGround;
      uniform float uLevel;
      uniform float uFilm;
      varying vec3 vWorld;
      varying vec2 vPond;
      void main() {
        // Fuera de una depresión el agua es una película que sigue el suelo y muere en el borde.
        float film = uFilm > 0.0005 ? aGround.x + uFilm * (1.0 - smoothstep(0.35, 1.02, aGround.y)) - 0.02 * smoothstep(0.7, 1.02, aGround.y) : -9.0;
        float y = max(uLevel, film);
        vPond = vec2(y - aGround.x, aGround.y);
        vec4 w = modelMatrix * vec4(position.x, y, position.z, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uFill;
      varying vec3 vWorld;
      varying vec2 vPond;
      ${STUDIO_GLSL}
      ${NOISE_GLSL}
      ${GLASS_OUTPUT_GLSL}
      float ripple(vec2 p) {
        float t = uTime;
        return dnNoise2(p * 5.0 + vec2(t * 0.16, t * 0.09)) * 0.6
             + dnNoise2(p * 11.0 - vec2(t * 0.21, -t * 0.13)) * 0.28
             + dnNoise2(p * 23.0 + vec2(-t * 0.17, t * 0.26)) * 0.12;
      }
      void main() {
        float ragged = (dnFbm2(vWorld.xz * 9.0) - 0.5) * 0.3;
        float outline = 1.0 - smoothstep(1.05, 1.1, vPond.y + ragged * 0.6);
        float depth = max(vPond.x, 0.0);
        float shore = smoothstep(0.0, 0.007, vPond.x);
        float body = shore * outline * smoothstep(0.0, 0.03, uFill);
        if (body < 0.004) discard;
        vec3 V = normalize(cameraPosition - vWorld);
        float e = 0.012;
        float h0 = ripple(vWorld.xz);
        vec2 slope = vec2(ripple(vWorld.xz + vec2(e, 0.0)) - h0, ripple(vWorld.xz + vec2(0.0, e)) - h0) / e;
        // La orilla se curva hacia arriba (menisco) y ahí se apagan las ondas.
        vec3 N = normalize(vec3(-slope.x * 0.026 * shore, 1.0, -slope.y * 0.026 * shore));
        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = 0.035 + 0.965 * pow(1.0 - ndv, 5.0);
        vec3 R = reflect(-V, N);
        vec3 sky = studioRadiance(normalize(R * 17.0 + vWorld), 0.09);
        // Los reflejos bajos chocan con la vegetación, no con la sala.
        float canopy = (1.0 - smoothstep(0.35, 0.95, R.y + (dnNoise2(vWorld.xz * 7.0 + R.xz * 5.0) - 0.5) * 0.35));
        vec3 foliage = uAmbient * vec3(0.05, 0.072, 0.03) * (0.6 + 0.8 * dnNoise2(R.xz * 9.0 + vWorld.xz * 4.0));
        // Destellos: las crestas más inclinadas recogen la ventana aunque el plano medio no la vea.
        vec3 crest = reflect(-V, normalize(vec3(-slope.x * 0.13, 1.0, -slope.y * 0.13)));
        vec3 glint = max(studioRadiance(normalize(crest * 17.0 + vWorld), 0.12) - uRoom * 1.4, 0.0) * smoothstep(0.004, 0.03, depth);
        vec3 refl = mix(sky * 0.55, foliage, canopy * 0.8) + glint * 1.7;
        refl += uSunColor * pow(max(dot(R, uSunDir), 0.0), 700.0) * 2.2;
        // Absorción: agua ámbar-verdosa, como la de un suelo con taninos.
        float path = depth / max(sqrt(1.0 - (1.0 - ndv * ndv) / 1.77), 0.3);
        float murk = 1.0 - exp(-path * 10.0);
        vec3 water = (uAmbient * 0.75 + uSunColor * 0.12) * mix(vec3(0.05, 0.05, 0.024), vec3(0.0075, 0.016, 0.0105), murk);
        float absorb = mix(0.1, 0.93, murk) * body;
        float cover = min(fresnel, 0.92) * body;
        // Fina línea clara del menisco.
        float rim = body * (1.0 - smoothstep(0.004, 0.02, depth)) * 0.1;
        vec3 c = water * absorb * (1.0 - cover) + refl * cover + uAmbient * rim * 0.5;
        gl_FragColor = glassOutput(c, 1.0 - (1.0 - absorb) * (1.0 - cover));
      }`,
  })
}

function syncWater(uniforms: WaterUniforms, eco: EcoState, id: string, shape: PondShape, capacity: number, dt: number): void {
  const goal = pondFill(eco.ponds[id] ?? 0, capacity)
  const current = uniforms.uFill.value
  const fill = current < 0 ? goal : current + (goal - current) * (1 - Math.exp(-dt / 0.35))
  uniforms.uFill.value = fill
  uniforms.uLevel.value = pondLevel(shape, fill)
  uniforms.uFilm.value = pondFilm(shape, fill)
}

/** Lámina de agua de una zona de agua. Coordenadas de mundo: no hay que situarla en un grupo desplazado. */
export function PondWater({ element, design, getEco }: PondWaterProps) {
  const { container, substrate, terrain } = design
  const { id, x, z, scale, yOffset } = element
  const shape = useMemo(() => pondShape({ substrate, terrain }, { x, z, scale, yOffset }), [substrate, terrain, x, z, scale, yOffset])
  const geometry = useMemo(() => buildWater({ container, substrate, terrain }, shape), [container, substrate, terrain, shape])
  useEffect(() => () => geometry.dispose(), [geometry])

  const kit = useMemo(() => {
    const uniforms: WaterUniforms = { uLevel: { value: 0 }, uFilm: { value: 0 }, uFill: { value: -1 } }
    return { uniforms, material: createWaterMaterial(uniforms) }
  }, [])
  useEffect(() => () => kit.material.dispose(), [kit])

  const capacity = pondCapacity({ scale })
  useFrame((_, delta) => syncWater(kit.uniforms, getEco(), id, shape, capacity, Math.min(delta, 0.1)))

  return <mesh name={`pond-${id}`} geometry={geometry} material={kit.material} renderOrder={RENDER_ORDER.water} frustumCulled={false} raycast={noRaycast} />
}

const noRaycast = () => undefined
