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
  /** Riego que ya ha sonado. Los seguidos se suman al mismo suceso: suena lo que se añade. */
  let poured = { id: 0, liters: 0 }
  let epoch = -1

  const audible = () => useSound.getState().on && !document.hidden
  const tick = () => {
    if (!player || !audible()) {
      // Lo que se riega en silencio no suena después.
      epoch = -1
      return
    }
    const eco = getEco()
    const { snapshot, design } = useStudio.getState()
    const { minutes, environment } = getSceneLight()
    player.update(ambienceOf({
      minutes, photoperiod: environment.photoperiod, ventilation: environment.ventilation, biome: biomeOf(design).id, temperature: snapshot.summary.airTemperature,
      condensation: eco.condensation, pondWater: Object.values(eco.ponds).reduce((a, b) => a + b, 0), isopods: snapshot.summary.fauna.isopods,
    }))
    const { id, liters } = lastPour()
    // Al abrir otro terrario, sus riegos son historia; al deshacer, se vuelve a uno que ya sonó.
    const fresh = epoch !== useStudio.getState().epoch || id < poured.id ? 0 : liters - (id === poured.id ? poured.liters : 0)
    epoch = useStudio.getState().epoch
    poured = { id, liters }
    if (id > 0 && fresh > 0) player.shower(fresh)
  }
  const lastPour = () => {
    const e = getEco().events.findLast((x) => x.kind === 'watering')
    return e ? { id: e.id, liters: Number(e.data.liters) || 0 } : { id: 0, liters: 0 }
  }
  const refresh = () => {
    if (audible() && !context && typeof AudioContext !== 'undefined') {
      context = new AudioContext()
      player = new AmbiencePlayer(context)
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
