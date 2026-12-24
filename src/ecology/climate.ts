import { clamp, clamp01, smoothstep } from '@/core/math'
import type { EnvironmentSettings } from '@/domain/types'
import { sunElevation } from './daylight'
import { type Grid, saturation } from './grid'
import {
  AIR_TAU_HOURS, COVER_EVAPORATION_SHELTER, DT_DAY, EVAPORATION_WET_SATURATION, FILM_VISIBLE, GLASS_CONDUCTANCE, GLASS_INNER_WEIGHT,
  GLASS_NIGHT_COOLING, GLASS_SOLAR_GAIN, GLASS_TAU_HOURS, GREENHOUSE_GAIN, HUMIDIFIER_STRENGTH, LOCAL_HUMIDITY_COUPLING, POND_CONDUCTANCE, relaxation,
  ROOM_HUMIDITY, ROOM_WARMEST_HOUR, SOIL_CONDUCTANCE, SOIL_EVAPORATIVE_COOLING, SOIL_SUN_GAIN, SOIL_TAU_HOURS, STOMATA_FULL_LIGHT,
  STOMATA_NIGHT, TRANSPIRATION_VPD, VENTILATION_CONDUCTANCE, VENTILATION_STIRRING,
} from './params'
import { type EcoState, MINUTES_PER_DAY } from './types'

// ---------------------------------------------------------------------------- Psicrometría

/** Presión de vapor de saturación sobre agua líquida (hPa). Fórmula de Magnus-Tetens. */
export const saturationPressure = (celsius: number): number => 6.112 * Math.exp((17.62 * celsius) / (243.12 + celsius))

/** Punto de rocío (°C) de un aire con presión de vapor `pressure` (hPa). */
export function dewPoint(pressure: number): number {
  const g = Math.log(Math.max(pressure, 1e-6) / 6.112)
  return (243.12 * g) / (17.62 - g)
}

/** Litros de agua líquida equivalente por hPa de vapor en `volume` litros de aire (gas ideal: 216,7 g·K/(m³·hPa)). */
export const vaporCapacity = (volume: number, celsius: number): number => (2.167e-4 * volume) / (celsius + 273.15)

export const vaporPressure = (state: EcoState, grid: Grid): number =>
  state.air.vapor / vaporCapacity(grid.airVolume, state.air.temperature)

// ---------------------------------------------------------------------------- Temperatura

export const roomTemperatureAt = (minutes: number, env: EnvironmentSettings, offset = 0): number =>
  env.roomTemperature + offset + env.temperatureSwing * Math.cos(2 * Math.PI * ((minutes % MINUTES_PER_DAY) / MINUTES_PER_DAY - ROOM_WARMEST_HOUR / 24))

const airTarget = (room: number, daylight: number, env: EnvironmentSettings, warming: number) =>
  room + GREENHOUSE_GAIN * warming * daylight * (1 - clamp01(env.ventilation))

function glassTarget(room: number, air: number, minutes: number, daylight: number, env: EnvironmentSettings): number {
  const night = smoothstep(0, 0.25, -sunElevation(minutes, env.photoperiod))
  return room + GLASS_INNER_WEIGHT * (air - room) + GLASS_SOLAR_GAIN * daylight - GLASS_NIGHT_COOLING * night
}

const AIR_STEP = relaxation(AIR_TAU_HOURS)
const GLASS_STEP = relaxation(GLASS_TAU_HOURS)
const SOIL_STEP = relaxation(SOIL_TAU_HOURS)

/** Requiere `updateLight` del mismo instante. */
export function updateTemperatures(state: EcoState, grid: Grid, env: EnvironmentSettings): void {
  const { cells, air } = state
  const room = roomTemperatureAt(state.minutes, env, grid.factors.roomOffset)
  const dryness = 1 - air.humidity
  air.temperature += (airTarget(room, state.daylight, env, grid.factors.warming) - air.temperature) * AIR_STEP
  state.glassTemperature += (glassTarget(room, air.temperature, state.minutes, state.daylight, env) - state.glassTemperature) * GLASS_STEP
  for (const c of grid.active) {
    const wet = Math.min(1, saturation(cells.soilWater[c], grid.capacity[c]))
    const target = air.temperature + SOIL_SUN_GAIN * grid.factors.warming * cells.light[c] - SOIL_EVAPORATIVE_COOLING * wet * dryness
    cells.temperature[c] += (target - cells.temperature[c]) * SOIL_STEP
  }
}

/** Temperaturas de partida: régimen diario medio más la fase de la hora inicial. */
export function initializeTemperatures(state: EcoState, grid: Grid, env: EnvironmentSettings): void {
  const room = roomTemperatureAt(state.minutes, env, grid.factors.roomOffset)
  state.air.temperature = airTarget(room, state.daylight, env, grid.factors.warming)
  state.glassTemperature = glassTarget(room, state.air.temperature, state.minutes, state.daylight, env)
  // El suelo va retrasado: se inicia a medio camino entre la media diaria y el aire actual.
  for (const c of grid.active) state.cells.temperature[c] = (env.roomTemperature + grid.factors.roomOffset + state.air.temperature) / 2
}

// ---------------------------------------------------------------------------- Balance de vapor

/** Ni la tapa mejor cerrada es hermética: las fugas también se multiplican, aunque la apertura indicada sea cero. */
const GASKET = 0.005
const leakyOpening = (opening: number, leakage: number) => leakage === 1 ? opening : Math.max(0, (opening + GASKET) * leakage - GASKET)

/**
 * Intercambio de vapor de un paso: suelo, plantas, zonas de agua, cristal y habitación.
 *
 * El aire guarda ~0,2 g de vapor y los flujos lo renuevan varias veces por paso, así que el balance
 * explícito sería inestable. Cada flujo es G·(e_fuente − e_aire) y se resuelve Euler implícito:
 *   e = (C·e₀ + Σ G_k·e_k) / (C + Σ G_k)
 * que es una media ponderada: siempre positiva y acotada por las fuentes, sea cual sea el paso.
 * Las conductancias de fuentes limitadas se recortan antes con G·e_k ≤ agua disponible, lo que garantiza
 * que ningún depósito quede en negativo y que la suma aplicada sea exactamente la resuelta.
 */
export function exchangeVapor(state: EcoState, grid: Grid, env: EnvironmentSettings): void {
  const { cells, air, ledger } = state
  const { scratch, capacity, plants, ponds } = grid
  const { cellPressure, soilConductance, rootConductance, pondConductance, canopyLight } = scratch
  const ventilation = clamp01(env.ventilation)
  const stirring = 1 + VENTILATION_STIRRING * ventilation
  const storage = vaporCapacity(grid.airVolume, air.temperature)
  let conductance = storage
  let supply = air.vapor

  const soilBase = SOIL_CONDUCTANCE * grid.factors.evaporation * grid.cellArea * DT_DAY * stirring
  for (const c of grid.active) {
    const pressure = saturationPressure(cells.temperature[c])
    cellPressure[c] = pressure
    const wet = smoothstep(0, EVAPORATION_WET_SATURATION, saturation(cells.soilWater[c], capacity[c]))
    const shelter = 1 - COVER_EVAPORATION_SHELTER * Math.min(1, cells.cover[c])
    const g = Math.min(soilBase * wet * shelter * grid.exposed[c], (cells.soilWater[c] * grid.drawFraction[c]) / pressure)
    soilConductance[c] = g
    conductance += g
    supply += g * pressure
  }

  const openPressure = saturationPressure(air.temperature)
  for (let i = 0; i < plants.length; i++) {
    const g = plants[i]
    const p = state.plants[g.id]
    const alive = p?.alive === true
    const leafArea = alive ? (p.size * g.scale) ** 2 : 0
    const lit = Math.min(1, canopyLight[i] / STOMATA_FULL_LIGHT)
    const stomata = alive ? (STOMATA_NIGHT + (1 - STOMATA_NIGHT) * (g.spec.nightStomata ? 1 - lit : lit)) * p.hydration : 0
    const demand = (g.spec.waterUse * grid.factors.evaporation * leafArea * stomata * DT_DAY) / TRANSPIRATION_VPD
    for (let k = g.rootFrom; k < g.rootTo; k++) {
      const c = grid.rootCell[k]
      // La hoja transpira a una temperatura intermedia entre el aire y el suelo que tiene debajo.
      const pressure = (openPressure + cellPressure[c]) / 2
      const reachable = smoothstep(g.spec.soilMoisture[0] * 0.6, g.spec.soilMoisture[1], saturation(cells.soilWater[c], capacity[c]))
      const gk = Math.min(demand * grid.rootWeight[k] * reachable, (cells.soilWater[c] * grid.drawFraction[c]) / pressure)
      rootConductance[k] = gk
      conductance += gk
      supply += gk * pressure
    }
  }

  for (let i = 0; i < ponds.length; i++) {
    const water = state.ponds[ponds[i].id] ?? 0
    const g = Math.min(POND_CONDUCTANCE * ponds[i].area * DT_DAY * stirring, (water * 0.5) / openPressure)
    pondConductance[i] = g
    conductance += g
    supply += g * openPressure
  }

  // Sin sustrato que lo tape, el agua del fondo evapora como una lámina libre.
  const bare = grid.bareArea > 0
    ? Math.min(POND_CONDUCTANCE * grid.bareArea * DT_DAY * stirring, (state.drainageWater * 0.5) / openPressure)
    : 0
  conductance += bare
  supply += bare * openPressure

  const roomPressure = ROOM_HUMIDITY * saturationPressure(roomTemperatureAt(state.minutes, env, grid.factors.roomOffset))
  const exchange = VENTILATION_CONDUCTANCE * leakyOpening(ventilation, grid.factors.leakage) * DT_DAY
  conductance += exchange
  supply += exchange * roomPressure

  // El humidificador entra en el mismo reparto: secar el aire a la fuerza también acelera la evaporación.
  const held = env.heldHumidity === null ? 0 : HUMIDIFIER_STRENGTH * (conductance + GLASS_CONDUCTANCE * grid.glassArea * DT_DAY)
  const heldPressure = (env.heldHumidity ?? 0) * openPressure
  conductance += held
  supply += held * heldPressure

  // El cristal condensa o evapora según el lado del rocío en que quede el aire sin él.
  const glassPressure = saturationPressure(state.glassTemperature)
  const glassFull = GLASS_CONDUCTANCE * grid.glassArea * DT_DAY
  let pressure = supply / conductance
  if (pressure > glassPressure) {
    pressure = (supply + glassFull * glassPressure) / (conductance + glassFull)
    state.glassWater += glassFull * (pressure - glassPressure)
  } else if (state.glassWater > 0) {
    // Las gotas dispersas ofrecen menos superficie que una película continua.
    const film = glassFull * (0.3 + 0.7 * state.condensation)
    const wetPressure = (supply + film * glassPressure) / (conductance + film)
    const evaporated = film * (glassPressure - wetPressure)
    if (evaporated < state.glassWater) {
      pressure = wetPressure
      state.glassWater -= evaporated
    } else {
      pressure = (supply + state.glassWater) / conductance
      state.glassWater = 0
    }
  }

  // Flujos negativos = rocío sobre suelo, hojas o agua: el líquido queda en el mismo depósito.
  for (const c of grid.active) cells.soilWater[c] -= soilConductance[c] * (cellPressure[c] - pressure)
  for (let k = 0; k < rootConductance.length; k++) {
    const c = grid.rootCell[k]
    cells.soilWater[c] -= rootConductance[k] * ((openPressure + cellPressure[c]) / 2 - pressure)
  }
  for (let i = 0; i < ponds.length; i++) {
    if (pondConductance[i] > 0) state.ponds[ponds[i].id] -= pondConductance[i] * (openPressure - pressure)
  }
  state.drainageWater -= bare * (openPressure - pressure)
  const outflow = exchange * (pressure - roomPressure) + held * (pressure - heldPressure)
  if (outflow > 0) ledger.lost += outflow
  else ledger.input -= outflow

  // Lo que exceda la saturación del aire se deposita como niebla sobre el cristal.
  if (pressure > openPressure) {
    state.glassWater += storage * (pressure - openPressure)
    pressure = openPressure
  }
  air.vapor = storage * pressure
}

/** Magnitudes derivadas del vapor y la película: humedades relativas y vaho visible. */
export function updateHumidity(state: EcoState, grid: Grid, env: EnvironmentSettings): void {
  const { cells, air } = state
  const pressure = vaporPressure(state, grid)
  const openPressure = saturationPressure(air.temperature)
  air.humidity = clamp01(pressure / openPressure)
  state.condensation = 1 - Math.exp(-state.glassWater / (grid.glassArea * FILM_VISIBLE))
  const coupling = LOCAL_HUMIDITY_COUPLING * (1 - 0.7 * clamp01(env.ventilation))
  for (const c of grid.active) {
    // La capa de aire pegada al suelo está a medio camino entre ambos.
    const local = (openPressure + saturationPressure(cells.temperature[c])) / 2
    const wet = smoothstep(0, EVAPORATION_WET_SATURATION, saturation(cells.soilWater[c], grid.capacity[c]))
    cells.humidity[c] = clamp(pressure / local + (1 - pressure / local) * wet * coupling, 0, 1)
  }
}
