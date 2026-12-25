import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import type { DirectionalLight, HemisphereLight } from 'three'
import type { GetSceneLight, SceneProps } from '../contracts'
import { lerp, smoothstep } from '@/core/math'
import { CONTAINERS } from '@/domain/containers'
import { pace } from '../pace/signal'
import { detail } from '../shared/detail'
import { stage, studio } from '../shared/studio'
import { StudioEnvironment } from './environment'
import { createSkySample, sampleSky, skyElevation, solarPhase, type SkySample } from './sky'

const LIGHT_DISTANCE = 9
const DAY_ENVIRONMENT = 0.4
/** De noche el entorno pesa más: sin él, la tierra quedaría en negro. */
const NIGHT_ENVIRONMENT = 1.15

interface LightState {
  ready: boolean
  elevation: number
  phase: number
  strength: number
  sample: SkySample
}

/** Acerca la luz a su objetivo con una constante de tiempo corta: los saltos de hora no parpadean. */
function trackSky(s: LightState, minutes: number, photoperiod: number, strength: number, dt: number): SkySample {
  const k = s.ready ? 1 - Math.exp(-dt / 0.28) : 1
  s.ready = true
  s.elevation += (skyElevation(minutes, photoperiod) - s.elevation) * k
  s.phase += (solarPhase(minutes, photoperiod) - s.phase) * k
  s.strength += (strength - s.strength) * k
  return sampleSky(s.sample, s.elevation, s.phase, s.strength, stage.uDark.value)
}

function publishStudio(sky: SkySample, dt: number): void {
  studio.uSunDir.value.copy(sky.direction)
  studio.uSunColor.value.copy(sky.color).multiplyScalar(sky.intensity)
  studio.uWindow.value.copy(sky.window)
  studio.uRoom.value.copy(sky.room)
  studio.uFloor.value.copy(sky.floor)
  studio.uAmbient.value.copy(sky.ambient)
  studio.uTime.value = (studio.uTime.value + Math.min(dt, 1)) % 3600
}

/** Iluminación completa: sol/luna con sombra, relleno de cielo y mapa de entorno procedural. */
export function SceneLighting({ design, getLight }: Pick<SceneProps, 'design'> & { getLight: GetSceneLight }) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const sun = useRef<DirectionalLight>(null)
  const hemi = useRef<HemisphereLight>(null)
  const env = useRef<StudioEnvironment | null>(null)
  /** Tiempo (s) que la luz ha estado detenida. */
  const held = useRef(0)
  const light = useRef<LightState>({ ready: false, elevation: 0, phase: 0, strength: 1, sample: createSkySample() })

  useEffect(() => {
    const e = new StudioEnvironment(gl)
    env.current = e
    return () => {
      e.dispose(scene)
      env.current = null
    }
  }, [gl, scene])

  const spec = CONTAINERS[design.container]
  const centerY = spec.height * 0.42
  // Semilado de la cámara de sombra: cubre el recipiente y el arranque de su sombra en la mesa.
  const extent = Math.hypot(spec.height / 2 + 0.35, spec.footprint.shape === 'rect' ? spec.footprint.halfX : spec.footprint.radius) + 0.35

  useEffect(() => {
    const l = sun.current
    if (!l) return
    l.target.position.set(0, centerY, 0)
    l.target.updateMatrixWorld()
    const c = l.shadow.camera
    c.left = c.bottom = -extent
    c.right = c.top = extent
    c.near = LIGHT_DISTANCE - extent - 1.5
    // Con el sol bajo la sombra se alarga mucho sobre la mesa: el plano lejano debe alcanzarla.
    c.far = LIGHT_DISTANCE + extent + 10
    c.updateProjectionMatrix()
  }, [centerY, extent])

  useFrame((state, delta) => {
    if (pace.exposing) {
      held.current += delta
      return
    }
    const dt = pace.racing ? Infinity : Math.min(delta, 0.1) + held.current
    held.current = 0
    const { minutes, environment: { photoperiod, lightIntensity } } = getLight()
    const sky = trackSky(light.current, minutes, photoperiod, lightIntensity, dt)
    publishStudio(sky, dt)
    if (sun.current) {
      sun.current.position.copy(sky.direction).multiplyScalar(LIGHT_DISTANCE)
      sun.current.position.y += centerY
      sun.current.color.copy(sky.color)
      sun.current.intensity = sky.intensity
    }
    if (hemi.current) {
      hemi.current.color.copy(sky.ambient)
      hemi.current.groundColor.copy(sky.floor)
      hemi.current.intensity = sky.hemi
    }
    env.current?.update(state.scene, lerp(NIGHT_ENVIRONMENT, DAY_ENVIRONMENT, smoothstep(-0.12, 0.15, light.current.elevation)))
  }, -1)

  return (
    <>
      <directionalLight
        ref={sun}
        castShadow
        shadow-mapSize={detail.light ? [1024, 1024] : [2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.022}
        shadow-radius={3.2}
      />
      <hemisphereLight ref={hemi} />
    </>
  )
}
