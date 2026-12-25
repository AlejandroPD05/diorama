import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { useQuality } from '@/state/quality'
import { startTuning, stepsFor, tune } from './tuner'

/** Mide cada segundo de imagen y ajusta resolución y sombras al equipo. Dibuja React Three Fiber, como siempre. */
export function FullPace({ ratio, onRatio }: { ratio: number; onRatio: (ratio: number) => void }) {
  const gl = useThree((s) => s.gl)
  const meter = useRef({ since: 0, frames: 0, shadowAt: 0, tuning: startTuning() })

  useEffect(() => {
    // Con la pestaña oculta el navegador no pide fotogramas: ese hueco no es lentitud.
    const restart = () => {
      meter.current.since = 0
    }
    document.addEventListener('visibilitychange', restart)
    return () => {
      document.removeEventListener('visibilitychange', restart)
      gl.shadowMap.autoUpdate = true
    }
  }, [gl])

  useFrame(({ gl }) => {
    const m = meter.current
    const steps = stepsFor(ratio)
    const now = performance.now()
    const { shadowEvery } = steps[m.tuning.step]!
    gl.shadowMap.autoUpdate = shadowEvery === 0
    if (shadowEvery && now - m.shadowAt >= shadowEvery) {
      gl.shadowMap.needsUpdate = true
      m.shadowAt = now
    }
    if (!m.since) {
      m.since = now
      m.frames = 0
      return
    }
    m.frames++
    if (now - m.since < 1000) return
    const { giveUp, ...tuning } = tune(m.tuning, (m.frames * 1000) / (now - m.since), steps.length - 1)
    if (tuning.step !== m.tuning.step) onRatio(steps[tuning.step]!.ratio)
    m.tuning = tuning
    m.since = now
    m.frames = 0
    // Quien ha elegido la calidad alta a mano la conserva.
    if (giveUp) useQuality.getState().giveUp()
  })
  return null
}
