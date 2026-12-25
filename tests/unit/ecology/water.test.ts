import { describe, expect, it } from 'vitest'
import { createDemoDesign } from '@/domain/demo'
import { sculptTerrain } from '@/domain/terrain'
import type { ContainerKind } from '@/domain/types'
import { advanceEcosystem, applyEcoAction, createEcoState, summarize, syncEcoState, totalWater } from '@/ecology'
import { saturationPressure, vaporCapacity } from '@/ecology/climate'
import { gridFor } from '@/ecology/grid'
import { activeCells, DAY, design, mean, observe, plant, pond, rock, soilTotal, waterError, withEnvironment } from './helpers'

const garden = [plant('fern', 'fern', -0.4, -0.3), plant('fit', 'fittonia', 0.4, 0.1), plant('moss', 'moss', 0, 0.5), pond('pond', 0.5, 0.6)]

describe('balance de agua', () => {
  it.each<ContainerKind>(['dome', 'sphere', 'cylinder', 'box'])('se conserva 60 días con riegos, ediciones y ventilación (%s)', (container) => {
    let d = design(garden, {}, { container, relief: 0.2 })
    const s = createEcoState(d)
    let worst = 0
    const run = (days: number) => observe(s, d, days, () => { worst = Math.max(worst, waterError(s)) })
    const edit = (next: typeof d) => {
      d = next
      syncEcoState(s, d)
      expect(waterError(s)).toBeLessThan(1e-9)
    }
    run(10)
    applyEcoAction(s, d, { type: 'water', liters: 0.4 })
    applyEcoAction(s, d, { type: 'water', liters: 0.1, x: 0.5, z: 0.6, radius: 0.3 })
    run(10)
    edit({ ...d, elements: [...d.elements.filter((e) => e.id !== 'pond' && e.id !== 'fit'), pond('pond-2', -0.5, 0.5, 0.5), rock('rock', 0.3, 0.3)] })
    run(10)
    d = withEnvironment(d, { ventilation: 1 })
    run(5)
    edit({ ...d, terrain: sculptTerrain(d.terrain, 0.2, 0.2, 0.8, 0.3, -0.4, 0.8) })
    edit({ ...d, substrate: d.substrate.slice(1) })
    d = withEnvironment(d, { ventilation: 0 })
    run(10)
    edit({ ...d, container: container === 'box' ? 'sphere' : 'box' })
    applyEcoAction(s, d, { type: 'water', liters: 2 })
    run(15)
    expect(worst).toBeLessThan(1e-9)
  })

  it('un terrario ventilado y sin riego se seca de forma progresiva', () => {
    const d = design(garden, { ventilation: 1 })
    const s = createEcoState(d)
    const readings = [soilTotal(s)]
    for (let i = 0; i < 6; i++) {
      advanceEcosystem(s, d, 5 * DAY)
      readings.push(soilTotal(s))
    }
    for (let i = 1; i < readings.length; i++) expect(readings[i]).toBeLessThan(readings[i - 1])
    expect(readings.at(-1)).toBeLessThan(readings[0] / 2)
    expect(s.ledger.lost).toBeGreaterThan(0)
  })

  it('sellado no pierde agua y sigue húmedo semanas después', () => {
    const d = design(garden, { ventilation: 0 })
    const s = createEcoState(d)
    const before = totalWater(s)
    advanceEcosystem(s, d, 42 * DAY)
    expect(s.ledger.lost).toBe(0)
    expect(totalWater(s)).toBeCloseTo(before, 9)
    expect(s.air.humidity).toBeGreaterThan(0.8)
    expect(summarize(s, d).soilMoisture).toBeGreaterThan(0.5)
  })

  it('abrir más la tapa pierde más agua', () => {
    const lost = [0, 0.1, 0.5, 1].map((ventilation) => {
      const d = design(garden, { ventilation })
      const s = createEcoState(d)
      advanceEcosystem(s, d, 5 * DAY)
      return s.ledger.lost
    })
    for (let i = 1; i < lost.length; i++) expect(lost[i]).toBeGreaterThan(lost[i - 1])
  })
})

describe('condensación', () => {
  it('el agua del cristal vuelve al suelo, sobre todo junto a la pared', () => {
    const d = design([], { ventilation: 0 })
    const s = createEcoState(d)
    // Mismo estado con y sin una película añadida: la diferencia aísla el retorno.
    const wet = structuredClone(s)
    const film = 0.03
    wet.glassWater += film
    wet.ledger.input += film
    advanceEcosystem(s, d, DAY)
    advanceEcosystem(wet, d, DAY)
    const ground = (e: typeof s) => soilTotal(e) + e.drainageWater
    expect(ground(wet) - ground(s)).toBeGreaterThan(film * 0.6)
    const grid = gridFor(d)
    const gain = (c: number) => wet.cells.soilWater[c] - s.cells.soilWater[c]
    const cells = activeCells(s)
    const edge = cells.filter((c) => grid.rim[c])
    const centre = cells.filter((c) => Math.hypot(grid.x[c], grid.z[c]) < 0.5)
    expect(mean(edge.map(gain))).toBeGreaterThan(2 * mean(centre.map(gain)))
    expect(mean(centre.map(gain))).toBeGreaterThan(0)
    expect(waterError(wet)).toBeLessThan(1e-9)
  })

  it('un cristal frío condensa y uno cálido no', () => {
    const d = design([], { ventilation: 0, temperatureSwing: 0, lightIntensity: 0 })
    const cold = createEcoState(d)
    const warm = structuredClone(cold)
    cold.glassTemperature -= 8
    warm.glassTemperature += 8
    advanceEcosystem(cold, d, 10)
    advanceEcosystem(warm, d, 10)
    expect(cold.glassWater).toBeGreaterThan(warm.glassWater)
  })
})

describe('aire y suelo', () => {
  it('el vapor nunca supera la saturación, ni con el aire forzado muy por encima', () => {
    const d = design(garden, { ventilation: 0, roomTemperature: 30, temperatureSwing: 8 })
    const grid = gridFor(d)
    const s = createEcoState(d)
    const excess = 0.01
    s.air.vapor += excess
    s.ledger.input += excess
    observe(s, d, 3, () => {
      const limit = saturationPressure(s.air.temperature) * vaporCapacity(grid.airVolume, s.air.temperature)
      expect(s.air.vapor).toBeLessThanOrEqual(limit * (1 + 1e-12))
    })
    expect(waterError(s)).toBeLessThan(1e-9)
  })

  it('el balance implícito del aire no oscila entre pasos con condiciones constantes', () => {
    const d = design(garden, { ventilation: 1, temperatureSwing: 0, lightIntensity: 0 })
    const s = createEcoState(d)
    advanceEcosystem(s, d, DAY)
    let previous = s.air.vapor
    let flips = 0
    let direction = 0
    observe(s, d, 2, () => {
      const change = Math.sign(s.air.vapor - previous)
      if (change !== 0 && direction !== 0 && change !== direction) flips++
      if (change !== 0) direction = change
      previous = s.air.vapor
    })
    expect(flips).toBeLessThanOrEqual(2)
  })

  it('el riego local moja la zona regada y el exceso percola al drenaje', () => {
    const d = design([], { ventilation: 0 })
    const grid = gridFor(d)
    const s = createEcoState(d)
    const before = s.cells.soilWater.slice()
    applyEcoAction(s, d, { type: 'water', liters: 0.15, x: -0.8, z: 0, radius: 0.3 })
    for (const c of activeCells(s)) {
      if (Math.hypot(grid.x[c] + 0.8, grid.z[c]) > 0.6) expect(s.cells.soilWater[c]).toBe(before[c])
    }
    const drainage = s.drainageWater
    advanceEcosystem(s, d, 12 * 60)
    expect(s.drainageWater).toBeGreaterThan(drainage)
  })

  it('retirar el agua sobrante deja lleno el drenaje, cuadra el balance y solo se apunta si sobraba', () => {
    const d = design()
    const s = createEcoState(d)
    applyEcoAction(s, d, { type: 'water', liters: 3 })
    const { surplusWater } = summarize(s, d)
    expect(surplusWater).toBeGreaterThan(0.1)
    expect(s.diagnoses.map((x) => x.kind)).toContain('waterlogged-base')
    applyEcoAction(s, d, { type: 'drain' })
    expect(summarize(s, d).surplusWater).toBeCloseTo(0, 9)
    expect(s.drainageWater).toBeGreaterThan(0)
    expect(s.diagnoses.map((x) => x.kind)).not.toContain('waterlogged-base')
    expect(totalWater(s)).toBeCloseTo(s.ledger.input - s.ledger.lost, 6)
    expect(s.events.at(-1)).toMatchObject({ kind: 'environment', data: { metric: 'drained', value: surplusWater } })
    const { length } = s.events
    applyEcoAction(s, d, { type: 'drain' })
    expect(s.events).toHaveLength(length)
  })

  it('un suelo seco recupera por capilaridad el agua del drenaje', () => {
    const d = design([], { ventilation: 0 })
    const full = createEcoState(d)
    full.cells.soilWater = full.cells.soilWater.map((w) => w * 0.3)
    const empty = structuredClone(full)
    full.drainageWater = 0.4
    empty.drainageWater = 0
    advanceEcosystem(full, d, 5 * DAY)
    advanceEcosystem(empty, d, 5 * DAY)
    expect(full.drainageWater).toBeLessThan(0.35)
    expect(soilTotal(full)).toBeGreaterThan(soilTotal(empty) + 0.05)
  })

  it('una zona de agua medio vacía se repone desde el drenaje', () => {
    const d = design([pond('w', 0, 0)], { ventilation: 0 })
    const refill = (drainage: number) => {
      const s = createEcoState(d)
      s.ponds.w /= 2
      s.drainageWater = drainage
      advanceEcosystem(s, d, DAY)
      return s.ponds.w
    }
    expect(refill(0.4)).toBeGreaterThan(refill(0) * 1.2)
  })

  it('de noche el cristal baja de la temperatura de la habitación y de día la supera', () => {
    const d = design([], { ventilation: 1, temperatureSwing: 0, roomTemperature: 22 })
    const s = createEcoState(d, { startMinutes: 0 })
    advanceEcosystem(s, d, 4 * 60)
    expect(s.glassTemperature).toBeLessThan(21.5)
    advanceEcosystem(s, d, 9 * 60)
    expect(s.glassTemperature).toBeGreaterThan(22.5)
  })

  it('sin capa de drenaje, regar en exceso encharca más', () => {
    const run = (substrate: Parameters<typeof design>[2]) => {
      const d = design([], { ventilation: 0 }, substrate)
      const s = createEcoState(d)
      applyEcoAction(s, d, { type: 'water', liters: 0.9 })
      advanceEcosystem(s, d, 2 * DAY)
      return soilTotal(s) / s.cells.soilCapacity.reduce((a, b) => a + b, 0)
    }
    const drained = run({ substrate: [{ material: 'gravel', thickness: 0.4 }, { material: 'soil', thickness: 0.3 }] })
    const undrained = run({ substrate: [{ material: 'soil', thickness: 0.3 }] })
    expect(undrained).toBeGreaterThan(drained)
    expect(undrained).toBeGreaterThan(1)
  })

  it('el agua se acumula en las zonas bajas', () => {
    const flat = design([], { ventilation: 0 })
    const d = { ...flat, terrain: sculptTerrain(sculptTerrain(flat.terrain, -0.7, 0, 0.6, 0.4, -0.4, 0.8), 0.7, 0, 0.6, -0.3, -0.4, 0.8) }
    const grid = gridFor(d)
    const s = createEcoState(d)
    advanceEcosystem(s, d, 15 * DAY)
    const around = (x: number) => mean(activeCells(s).filter((c) => Math.hypot(grid.x[c] - x, grid.z[c]) < 0.3)
      .map((c) => s.cells.soilWater[c] / s.cells.soilCapacity[c]))
    expect(around(0.7)).toBeGreaterThan(around(-0.7))
  })

  it('un recipiente sin sustrato admite riego y lo evapora', () => {
    const d = design([], { ventilation: 1 }, { substrate: [] })
    const s = createEcoState(d)
    applyEcoAction(s, d, { type: 'water', liters: 0.1 })
    expect(s.drainageWater).toBeCloseTo(0.1, 6)
    advanceEcosystem(s, d, 3 * DAY)
    expect(s.drainageWater).toBeLessThan(0.1)
    expect(waterError(s)).toBeLessThan(1e-9)
  })

  it('las zonas de agua se mantienen aprovisionadas en la demo', () => {
    const d = createDemoDesign()
    const s = createEcoState(d)
    const [id] = Object.keys(s.ponds)
    const full = s.ponds[id]
    advanceEcosystem(s, d, 14 * DAY)
    expect(s.ponds[id]).toBeGreaterThan(full * 0.6)
  })
})
