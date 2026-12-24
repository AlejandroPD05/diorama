import type { Ambience } from './ambience'

/** Ventana con la que se programan los sucesos por adelantado (s). */
const AHEAD = 0.5
export const TICK_MS = 200
const FADE = 1.2
const VOLUME = 1.5

const between = (low: number, high: number) => low + Math.random() * (high - low)

function noise(context: BaseAudioContext, seconds: number, brown: boolean): AudioBuffer {
  const buffer = context.createBuffer(1, Math.floor(context.sampleRate * seconds), context.sampleRate)
  const data = buffer.getChannelData(0)
  let level = 0
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1
    level = (level + 0.02 * white) / 1.02
    data[i] = brown ? level * 3.5 : white
  }
  // El final se funde con el principio: así el bucle no hace clic.
  const seam = Math.floor(context.sampleRate * 0.2)
  for (let i = 0; i < seam; i++) {
    const k = i / seam
    data[data.length - seam + i] = data[data.length - seam + i]! * (1 - k) + data[i]! * k
  }
  return buffer
}

/** Sonido sintetizado del terrario: no hay grabaciones que descargar. */
export class AmbiencePlayer {
  private readonly context: BaseAudioContext
  private readonly out: GainNode
  private readonly air: GainNode
  private readonly babble: GainNode
  private readonly crickets: GainNode
  private readonly white: AudioBuffer
  private readonly next: Record<'chirp' | 'drip' | 'bird' | 'rustle', number>

  constructor(context: BaseAudioContext) {
    this.context = context
    this.out = new GainNode(context, { gain: 0 })
    this.out.connect(context.destination)
    this.white = noise(context, 2, false)
    this.air = this.bed(noise(context, 7, true), { type: 'lowpass', frequency: 420, Q: 0.3 })
    this.babble = this.bed(this.white, { type: 'bandpass', frequency: 620, Q: 1.4 })
    // La charca respira: sin esta oscilación el agua suena a estática.
    const wave = new OscillatorNode(context, { frequency: 0.37 })
    const depth = new GainNode(context, { gain: 0.35 })
    const swell = new GainNode(context, { gain: 0.65 })
    wave.connect(depth).connect(swell.gain)
    this.babble.disconnect()
    this.babble.connect(swell).connect(this.out)
    wave.start()
    this.crickets = new GainNode(context, { gain: 0 })
    this.crickets.connect(this.out)
    const now = context.currentTime
    this.next = { chirp: now, drip: now + 1, bird: now + 2, rustle: now + 3 }
  }

  private bed(buffer: AudioBuffer, filter: BiquadFilterOptions): GainNode {
    const source = new AudioBufferSourceNode(this.context, { buffer, loop: true })
    const gain = new GainNode(this.context, { gain: 0 })
    source.connect(new BiquadFilterNode(this.context, filter)).connect(gain).connect(this.out)
    source.start()
    return gain
  }

  setVolume(on: boolean): void {
    const { currentTime } = this.context
    this.out.gain.cancelScheduledValues(currentTime)
    this.out.gain.setTargetAtTime(on ? VOLUME : 0, currentTime, FADE / 4)
  }

  /** Lleva las capas continuas a su nivel y programa lo que suena hasta `until`. */
  update(a: Ambience, until = this.context.currentTime + AHEAD): void {
    const { currentTime } = this.context
    this.air.gain.setTargetAtTime(0.16 * a.air, currentTime, 0.8)
    this.babble.gain.setTargetAtTime(0.05 * a.babble, currentTime, 0.8)
    this.crickets.gain.setTargetAtTime(0.03 * a.crickets, currentTime, 1.2)
    this.schedule('chirp', a.crickets > 0.02 ? a.chirps : 0, until, 0.06, (t) => this.chirp(t))
    this.schedule('drip', a.drips, until, 0.8, (t) => this.drip(t))
    this.schedule('bird', a.birds, until, 0.7, (t) => this.bird(t))
    this.schedule('rustle', a.rustles, until, 0.8, (t) => this.rustle(t))
  }

  /** Gotas de un riego recién hecho. */
  shower(liters: number): void {
    const drops = Math.min(60, Math.round(12 + liters * 120))
    for (let i = 0; i < drops; i++) this.drip(this.context.currentTime + 0.1 + Math.random() ** 1.5 * 2.2)
  }

  private schedule(kind: keyof AmbiencePlayer['next'], perMinute: number, until: number, spread: number, play: (t: number) => void): void {
    const { currentTime } = this.context
    if (perMinute <= 0) {
      this.next[kind] = Math.max(this.next[kind], currentTime)
      return
    }
    const gap = 60 / perMinute
    // Si la frecuencia sube mucho, no se espera al suceso que estaba previsto con la anterior.
    this.next[kind] = Math.min(Math.max(this.next[kind], currentTime), currentTime + gap * (1 + spread))
    while (this.next[kind] < until) {
      play(this.next[kind])
      this.next[kind] += gap * between(1 - spread, 1 + spread)
    }
  }

  private tone(t: number, length: number, shape: OscillatorType, from: number, to: number, level: number, target: AudioNode): void {
    const osc = new OscillatorNode(this.context, { type: shape, frequency: from })
    const gain = new GainNode(this.context, { gain: 0 })
    osc.frequency.setValueAtTime(from, t)
    osc.frequency.exponentialRampToValueAtTime(to, t + length)
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(level, t + Math.min(0.01, length / 4))
    gain.gain.exponentialRampToValueAtTime(level / 500, t + length)
    osc.connect(gain).connect(target)
    osc.start(t)
    osc.stop(t + length)
  }

  private placed(pan: number): StereoPannerNode {
    const node = new StereoPannerNode(this.context, { pan })
    node.connect(this.out)
    return node
  }

  private chirp(t: number): void {
    const pitch = between(4150, 4450)
    for (let i = 0; i < 3; i++) this.tone(t + i * 0.032, 0.026, 'sine', pitch, pitch * 0.985, 1, this.crickets)
  }

  private drip(t: number): void {
    const pitch = between(700, 1500)
    this.tone(t, between(0.05, 0.11), 'sine', pitch, pitch * between(1.4, 2), between(0.03, 0.09), this.placed(between(-0.6, 0.6)))
  }

  private bird(t: number): void {
    const target = this.placed(between(-0.9, 0.9))
    const base = between(2300, 3600)
    const level = between(0.008, 0.022)
    const notes = 2 + Math.floor(Math.random() * 4)
    let at = t
    for (let i = 0; i < notes; i++) {
      const length = between(0.07, 0.17)
      this.tone(at, length, 'sine', base * between(0.9, 1.15), base * between(0.8, 1.35), level, target)
      at += length + between(0.03, 0.12)
    }
  }

  private rustle(t: number): void {
    const target = this.placed(between(-0.7, 0.7))
    const steps = 3 + Math.floor(Math.random() * 5)
    for (let i = 0; i < steps; i++) {
      const at = t + i * between(0.05, 0.09)
      const source = new AudioBufferSourceNode(this.context, { buffer: this.white })
      const gain = new GainNode(this.context, { gain: 0 })
      gain.gain.setValueAtTime(between(0.012, 0.03), at)
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.035)
      source.connect(new BiquadFilterNode(this.context, { type: 'highpass', frequency: 3200 })).connect(gain).connect(target)
      source.start(at, between(0, 1.8), 0.04)
    }
  }
}
