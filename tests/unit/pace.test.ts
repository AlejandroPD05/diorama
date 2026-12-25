import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { Pacer, split, take } from '@/graphics/pace/chunks'
import { OrbitForecast, placeOf, reachOf, turnTo } from '@/graphics/pace/orbit'
import { finestRatio, renewal } from '@/graphics/pace/renewal'
import { azimuthOf, isUsable, missing, nextInRing, type Place, RING_VIEWS } from '@/graphics/pace/ring'

describe('trozos de una imagen', () => {
  it('parte en franjas lo que llena mucha pantalla, sin dejar huecos', () => {
    const chunks = split('mesa', 2, 1_600_000, 26)
    expect(chunks.length).toBeGreaterThan(4)
    expect(chunks[0]!.band![0]).toBe(0)
    expect(chunks.at(-1)!.band![1]).toBe(1)
    chunks.slice(1).forEach((c, i) => expect(c.band![0]).toBeCloseTo(chunks[i]!.band![1]))
    for (const c of chunks) expect(c.cost).toBeLessThanOrEqual(26.01)
  })

  it('no parte una malla densa que apenas ocupa pantalla: cada franja repetiría sus triángulos', () => {
    expect(split('musgo', 200_000, 20_000, 26)).toHaveLength(1)
  })

  it('agrupa lo barato, deja solas las franjas y siempre avanza', () => {
    const queue = [...split('a', 10_000, 0, 26), ...split('b', 10_000, 0, 26), ...split('mesa', 2, 1_600_000, 26)]
    expect(take(queue, 26).map((c) => c.item)).toEqual(['a', 'b'])
    expect(take(queue, Infinity)).toHaveLength(1)
    let turns = 0
    while (queue.length) {
      expect(take(queue, 0).length).toBeGreaterThan(0)
      turns++
    }
    expect(turns).toBeLessThan(20)
  })

  it('reparte menos trabajo en un equipo lento y más en uno rápido', () => {
    const slow = new Pacer()
    const fast = new Pacer()
    for (let i = 0; i < 10; i++) {
      slow.learn(90, 26)
      fast.learn(8, 26)
    }
    expect(slow.budget(26)).toBeLessThan(26)
    expect(fast.budget(26)).toBeGreaterThan(26)
    for (let i = 0; i < 100; i++) slow.learn(900, 26)
    expect(slow.budget(26)).toBeGreaterThan(0)
  })
})

describe('corona de vistas', () => {
  const now: Place = { theta: 0.1, phi: 1.2, distance: 10, aspect: 2, minutes: 600 }
  const full = (change: Partial<Place> = {}) => Array.from({ length: RING_VIEWS }, (_, i) => ({ ...now, theta: azimuthOf(i), ...change }))

  it('empieza por la vista que está al lado de la cámara y acaba dando la vuelta entera', () => {
    const drawn: (Place | null)[] = Array.from({ length: RING_VIEWS }, () => null)
    const order: number[] = []
    for (let i = nextInRing(drawn, now); i !== null; i = nextInRing(drawn, now)) {
      order.push(i)
      drawn[i] = { ...now, theta: azimuthOf(i) }
    }
    expect(order.slice(0, 3)).toEqual([0, 1, RING_VIEWS - 1])
    expect(new Set(order).size).toBe(RING_VIEWS)
  })

  it('al girar a la misma altura no hay nada que repetir', () => {
    expect(nextInRing(full(), { ...now, theta: 2.7 })).toBeNull()
  })

  it.each([['la altura', { phi: 0.8 }], ['la distancia', { distance: 5 }], ['la hora', { minutes: 640 }]])('repite las vistas si cambia %s', (_, change) => {
    expect(nextInRing(full(), { ...now, ...change })).not.toBeNull()
  })

  it('no mezcla vistas con otra luz ni con otra forma de ventana', () => {
    expect(isUsable(now, { ...now, minutes: 640 })).toBe(true)
    expect(isUsable(now, { ...now, minutes: 700 })).toBe(false)
    expect(isUsable(now, { ...now, aspect: 0.5 })).toBe(false)
  })
})

describe('giro de la cámara', () => {
  const target = new Vector3(0, 1, 0)
  const cameraAt = (theta: number) => {
    const camera = new PerspectiveCamera(30, 2)
    camera.position.set(0, 4, 10)
    turnTo(camera, target, theta)
    return camera
  }

  it('gira alrededor del terrario sin cambiar de altura ni de distancia', () => {
    const from = placeOf(cameraAt(0), target, 0)
    const to = placeOf(cameraAt(2), target, 0)
    expect(to.theta).toBeCloseTo(2)
    expect(to.phi).toBeCloseTo(from.phi)
    expect(to.distance).toBeCloseTo(from.distance)
  })

  it('adelanta la cámara hacia donde se está girando, con un límite, y nada si está quieta', () => {
    const forecast = new OrbitForecast()
    for (let i = 0; i <= 20; i++) forecast.watch(cameraAt(i * 0.01), target, i * 16)
    const near = cameraAt(0.2)
    forecast.advance(near, target, 160)
    expect(placeOf(near, target, 0).theta).toBeCloseTo(0.3, 2)
    const far = cameraAt(0.2)
    forecast.advance(far, target, 5000)
    expect(placeOf(far, target, 0).theta).toBeLessThan(0.7)
    forecast.rest()
    const still = cameraAt(0.2)
    forecast.advance(still, target, 160)
    expect(placeOf(still, target, 0).theta).toBeCloseTo(0.2)
  })
})

describe('lo que le falta a una vista', () => {
  it('nada mientras el terrario quepa en ella, por mucho que se aleje la cámara', () => {
    expect(missing(3, 9, 2)).toBe(0)
  })

  it('más cuanto más se aleja la cámara de un primer plano, hasta verse el terrario entero', () => {
    expect(missing(1, 1, 2)).toBe(0)
    expect(missing(1, 1.5, 2)).toBeCloseTo(0.5)
    expect(missing(1, 9, 2)).toBeCloseTo(1)
  })

  it('una cámara abarca más cuanto más lejos está y menos cuanto más zoom tiene', () => {
    const camera = new PerspectiveCamera(90, 2)
    camera.position.set(0, 0, 4)
    expect(reachOf(camera, new Vector3())).toBeCloseTo(4)
    camera.zoom = 2
    expect(reachOf(camera, new Vector3())).toBeCloseTo(2)
    camera.aspect = 0.5
    expect(reachOf(camera, new Vector3())).toBeCloseTo(1)
  })
})

describe('imagen que sigue al reloj', () => {
  const lag = { racing: false, stopped: false, behind: 5, sinceDrawn: 0, cost: 400 }
  it('no dibuja nada si la imagen es de esta misma hora', () => {
    expect(renewal({ ...lag, behind: 0, stopped: true })).toBeNull()
    expect(renewal({ ...lag, behind: 0, racing: true })).toBeNull()
  })
  it('con el tiempo volando, un borrador en cuanto se queda atrás', () => {
    expect(renewal({ ...lag, racing: true })).toBeNull()
    expect(renewal({ ...lag, racing: true, behind: 25 })).toBe('draft')
  })
  it('al detenerse, la imagen definida sin esperar', () => {
    expect(renewal({ ...lag, stopped: true })).toBe('fine')
  })
  it('a ritmo normal, cuanto más cuesta menos se renueva, con un tope', () => {
    expect(renewal({ ...lag, sinceDrawn: 2400 })).toBeNull()
    expect(renewal({ ...lag, sinceDrawn: 2600 })).toBe('fine')
    expect(renewal({ ...lag, sinceDrawn: 2600, cost: 1000 })).toBeNull()
    expect(renewal({ ...lag, sinceDrawn: 10_100, cost: 9000 })).toBe('fine')
  })
  it('la imagen final dobla la resolución si cabe, y si no compensa no se hace', () => {
    expect(finestRatio(1280, 720)).toBe(2)
    expect(finestRatio(1920, 1080)).toBeGreaterThan(1.7)
    expect(finestRatio(3840, 2160)).toBe(0)
  })
})
