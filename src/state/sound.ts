import { create } from 'zustand'
import { ambienceOf } from '@/audio/ambience'
import { AmbiencePlayer, TICK_MS } from '@/audio/player'
import { biomeOf } from '@/domain/biomes'
import { loadPreferences, savePreferences } from './preferences'
import { getEco, getSceneLight, useStudio } from './studio'

interface SoundState {
  on: boolean
  toggle(): void
}

/** Apagado mientras no se pida: una página no debe sonar sola. */
export const useSound = create<SoundState>()((set, get) => ({
  on: loadPreferences().sound,
  toggle: () => {
    const on = !get().on
    savePreferences({ sound: on })
    set({ on })
  },
}))

/** Pone sonido al terrario mientras está en pantalla. Devuelve la función de parada. */
export function startSound(): () => void {
  let context: AudioContext | null = null
  let player: AmbiencePlayer | null = null
  let lastEvent = 0

  const audible = () => useSound.getState().on && !document.hidden
  const tick = () => {
    if (!player || !audible()) return
    const eco = getEco()
    const { snapshot, design } = useStudio.getState()
    const { minutes, environment } = getSceneLight()
    player.update(ambienceOf({
      minutes, photoperiod: environment.photoperiod, ventilation: environment.ventilation, biome: biomeOf(design).id, temperature: snapshot.summary.airTemperature,
      condensation: eco.condensation, pondWater: Object.values(eco.ponds).reduce((a, b) => a + b, 0), isopods: snapshot.summary.fauna.isopods,
    }))
    const last = eco.events.at(-1)
    if (last && last.id > lastEvent && last.kind === 'watering') player.shower(Number(last.data.liters) || 0)
    lastEvent = last?.id ?? 0
  }
  const refresh = () => {
    if (audible() && !context && typeof AudioContext !== 'undefined') {
      context = new AudioContext()
      player = new AmbiencePlayer(context)
      lastEvent = getEco().events.at(-1)?.id ?? 0
    }
    player?.setVolume(audible())
    // Sin un gesto previo el navegador lo deja en pausa: se reintenta con el primero.
    if (audible()) void context?.resume().catch(() => undefined)
    tick()
  }
  refresh()
  const timer = setInterval(tick, TICK_MS)
  const stopWatching = useSound.subscribe(refresh)
  document.addEventListener('visibilitychange', refresh)
  window.addEventListener('pointerdown', refresh)
  window.addEventListener('keydown', refresh)
  return () => {
    clearInterval(timer)
    stopWatching()
    document.removeEventListener('visibilitychange', refresh)
    window.removeEventListener('pointerdown', refresh)
    window.removeEventListener('keydown', refresh)
    void context?.close()
  }
}
