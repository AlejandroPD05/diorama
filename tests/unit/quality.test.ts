import { afterEach, describe, expect, it, vi } from 'vitest'
import { startTuning, stepsFor, tune, type Tuning } from '../../src/graphics/pace/tuner'
import { loadPreferences, savePreferences } from '../../src/state/preferences'
import { qualityOf } from '../../src/state/quality'
import { browserHelp } from '../../src/ui/quality/browser'
import { MemoryStorage } from './storage'

const last = stepsFor(1.75).length - 1
/** Pasa una serie de segundos por el ajuste; `fpsAt` da los fotogramas de cada escalón. */
function run(seconds: number, fpsAt: (step: number) => number, from: Tuning = startTuning()) {
  let t: Tuning = from
  const steps: number[] = []
  for (let i = 0; i < seconds; i++) {
    const r = tune(t, fpsAt(t.step), last)
    t = r
    steps.push(r.step)
    if (r.giveUp) return { t, steps, gaveUpAt: i + 1 }
  }
  return { t, steps, gaveUpAt: null }
}

describe('ajuste de la calidad al equipo', () => {
  it('no toca nada si va fluido o si solo hay un pico', () => {
    expect(run(60, () => 60).t.step).toBe(0)
    let t: Tuning = startTuning()
    for (const fps of [60, 12, 60, 60, 30, 60]) t = tune(t, fps, last)
    expect(t.step).toBe(0)
  })

  it('aligera las sombras antes que la resolución, y para donde va bien', () => {
    const steps = stepsFor(1.75)
    expect(steps[1]).toEqual({ ratio: 1.75, shadowEvery: 100 })
    expect(steps.map((s) => s.ratio)).toEqual([1.75, 1.75, 1.5, 1.25, 1, 0.8, 0.65])
    expect(run(40, (step) => (step < 3 ? 30 + step * 3 : 52)).t.step).toBe(3)
  })

  it('vuelve a subir una vez, y no oscila si vuelve a quedarse corto', () => {
    const { steps } = run(600, (step) => (step < 2 ? 30 : 60))
    const changes = steps.filter((s, i) => i > 0 && s !== steps[i - 1]).length
    expect(steps.at(-1)).toBe(2)
    expect(changes).toBeLessThanOrEqual(6)
  })

  it('con un límite ajeno a la gráfica recupera la resolución', () => {
    const { t, gaveUpAt } = run(60, () => 30)
    expect(t).toMatchObject({ step: 1, settled: true })
    expect(gaveUpAt).toBeNull()
  })

  it('pide la escena ligera si ni el último escalón se mueve', () => {
    expect(run(60, () => 8).gaveUpAt).toBeLessThan(25)
  })
})

describe('calidad elegida', () => {
  it('la automática es ligera sin tarjeta gráfica o si el equipo no puede; la elegida a mano manda', () => {
    expect(qualityOf({ choice: 'auto', software: false, struggling: false })).toBe('high')
    expect(qualityOf({ choice: 'auto', software: true, struggling: false })).toBe('light')
    expect(qualityOf({ choice: 'auto', software: false, struggling: true })).toBe('light')
    expect(qualityOf({ choice: 'high', software: true, struggling: true })).toBe('high')
  })
})

describe('línea sobre el dibujo por procesador', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('se da por leída una vez, y las preferencias guardadas antes de que existiera siguen valiendo', () => {
    const storage = new MemoryStorage()
    vi.stubGlobal('localStorage', storage)
    storage.setItem('diorama.preferences.v1', JSON.stringify({ theme: 'dark', quality: 'light', sound: true, guidesSeen: ['demo'] }))
    expect(loadPreferences()).toEqual({ theme: 'dark', quality: 'light', sound: true, guidesSeen: ['demo'], softwareNoticeSeen: false })
    savePreferences({ softwareNoticeSeen: true })
    savePreferences({ theme: 'light' })
    expect(loadPreferences()).toMatchObject({ theme: 'light', quality: 'light', softwareNoticeSeen: true })
  })
})

describe('dónde se activa la aceleración', () => {
  const chrome = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'
  it('da la página de ajustes de cada navegador', () => {
    expect(browserHelp(chrome).address).toBe('chrome://settings/system')
    expect(browserHelp(chrome, true).address).toBe('brave://settings/system')
    expect(browserHelp(`${chrome} Edg/140.0`).address).toBe('edge://settings/system')
    expect(browserHelp('Mozilla/5.0 (Windows NT 10.0; rv:140.0) Gecko/20100101 Firefox/140.0').name).toBe('Firefox')
    expect(browserHelp('Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15').address).toBeNull()
  })
})
