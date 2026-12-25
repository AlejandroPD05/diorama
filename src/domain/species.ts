import type { PlantSpeciesId } from './types'

/**
 * Parámetros ecológicos por especie. Son valores de diseño plausibles y ordenados entre sí,
 * no mediciones: ver docs/ECOLOGICAL_MODEL.md.
 *
 * Rangos de tolerancia [mín. letal, óptimo inferior, óptimo superior, máx. letal].
 */
export type Tolerance = readonly [number, number, number, number]

export interface SpeciesSpec {
  id: PlantSpeciesId
  name: string
  scientific: string
  description: string
  /** Fracción de crecimiento relativo por día en condiciones óptimas. */
  growthRate: number
  /** Luz diurna media recibida (0–1.5). */
  light: Tolerance
  /** Fracción de saturación del sustrato (0–1). */
  soilMoisture: Tolerance
  /** Humedad relativa del aire (0–1). */
  airHumidity: Tolerance
  /** Temperatura (°C). */
  temperature: Tolerance
  /** Agua transpirada a tamaño máximo, mediodía y aire seco (litros/día). */
  waterUse: number
  /** Unidades de nutriente por día a tamaño máximo. */
  nutrientUse: number
  /** Altura y radio de copa (dm) a tamaño 1 y escala 1. */
  maxHeight: number
  maxRadius: number
  /** 0 = muy sensible a la competencia por espacio, 1 = indiferente. */
  crowdingTolerance: number
  /** Opacidad de la copa: fracción de luz que intercepta a tamaño 1. */
  canopyDensity: number
  /** Radio de colonización lateral por día en óptimo (dm/día); 0 = no se expande. */
  spreadRate: number
  /** Fracción de biomasa que cae como hojarasca al día, en buen estado. */
  litterRate: number
  /**
   * Reserva de agua en tejidos: cuántas veces más tarda en perder la turgencia que una hoja común, que es 1.
   * También atenúa lo que nota un suelo seco.
   */
  waterStorage?: number
  /** Abre los estomas de noche (metabolismo CAM): transpira cuando el aire está más húmedo. */
  nightStomata?: boolean
  /** Se extiende pegada a la superficie y trepa por lo que encuentra. */
  carpet?: boolean
  /** `false` si no admite poda: un cactus o una roseta no se recortan. */
  prunable?: false
}

export const SPECIES: Record<PlantSpeciesId, SpeciesSpec> = {
  moss: {
    id: 'moss', name: 'Musgo', scientific: 'Hypnum sp.', description: 'Alfombra densa. Quiere humedad constante y poca luz.',
    growthRate: 0.035, light: [0.03, 0.12, 0.6, 1.3], soilMoisture: [0.12, 0.42, 0.95, 1.2], airHumidity: [0.35, 0.7, 1, 1.01],
    temperature: [2, 14, 25, 34], waterUse: 0.0025, nutrientUse: 0.012, maxHeight: 0.12, maxRadius: 0.5,
    crowdingTolerance: 0.9, canopyDensity: 0.1, spreadRate: 0.004, litterRate: 0.002, carpet: true,
  },
  fern: {
    id: 'fern', name: 'Helecho', scientific: 'Nephrolepis exaltata', description: 'Frondes arqueadas. Sombra luminosa y suelo húmedo.',
    growthRate: 0.045, light: [0.06, 0.22, 0.75, 1.4], soilMoisture: [0.14, 0.4, 0.85, 1.1], airHumidity: [0.3, 0.6, 0.98, 1.01],
    temperature: [6, 17, 27, 37], waterUse: 0.012, nutrientUse: 0.05, maxHeight: 1.15, maxRadius: 0.75,
    crowdingTolerance: 0.55, canopyDensity: 0.55, spreadRate: 0, litterRate: 0.006,
  },
  fittonia: {
    id: 'fittonia', name: 'Fittonia', scientific: 'Fittonia albivenis', description: 'Hojas de nervadura marcada. Se resiente enseguida sin agua.',
    growthRate: 0.04, light: [0.06, 0.2, 0.65, 1.15], soilMoisture: [0.18, 0.45, 0.8, 1.05], airHumidity: [0.4, 0.65, 0.98, 1.01],
    temperature: [10, 19, 27, 36], waterUse: 0.006, nutrientUse: 0.03, maxHeight: 0.32, maxRadius: 0.36,
    crowdingTolerance: 0.5, canopyDensity: 0.45, spreadRate: 0.001, litterRate: 0.006,
  },
  creeper: {
    id: 'creeper', name: 'Ficus rastrero', scientific: 'Ficus pumila', description: 'Tallos rastreros que colonizan suelo y piedra.',
    growthRate: 0.055, light: [0.05, 0.25, 0.9, 1.5], soilMoisture: [0.1, 0.32, 0.8, 1.1], airHumidity: [0.25, 0.55, 0.98, 1.01],
    temperature: [5, 16, 29, 39], waterUse: 0.007, nutrientUse: 0.035, maxHeight: 0.18, maxRadius: 0.8,
    crowdingTolerance: 0.75, canopyDensity: 0.3, spreadRate: 0.008, litterRate: 0.006, carpet: true,
  },
  broadleaf: {
    id: 'broadleaf', name: 'Peperomia', scientific: 'Peperomia obtusifolia', description: 'Hoja ancha y carnosa. Aguanta sequías cortas, no el encharcamiento.',
    growthRate: 0.032, light: [0.07, 0.28, 0.95, 1.45], soilMoisture: [0.08, 0.28, 0.68, 0.98], airHumidity: [0.2, 0.45, 0.92, 1.01],
    temperature: [9, 18, 29, 38], waterUse: 0.007, nutrientUse: 0.04, maxHeight: 0.6, maxRadius: 0.45,
    crowdingTolerance: 0.45, canopyDensity: 0.6, spreadRate: 0, litterRate: 0.005,
  },
  climber: {
    id: 'climber', name: 'Syngonium', scientific: 'Syngonium podophyllum', description: 'Porte vertical de hoja sagitada. Crece hacia la luz y da sombra.',
    growthRate: 0.05, light: [0.09, 0.32, 1, 1.5], soilMoisture: [0.12, 0.35, 0.8, 1.05], airHumidity: [0.3, 0.55, 0.96, 1.01],
    temperature: [9, 19, 30, 39], waterUse: 0.014, nutrientUse: 0.06, maxHeight: 1.7, maxRadius: 0.5,
    crowdingTolerance: 0.5, canopyDensity: 0.5, spreadRate: 0, litterRate: 0.007,
  },
  // Sotobosque templado: aguantan el frío y sufren con el calor de una casa.
  ivy: {
    id: 'ivy', name: 'Hiedra', scientific: 'Hedera helix', description: 'Trepa y tapiza a la sombra. Aguanta heladas, no el calor.',
    growthRate: 0.045, light: [0.03, 0.15, 0.9, 1.5], soilMoisture: [0.1, 0.32, 0.85, 1.1], airHumidity: [0.2, 0.5, 0.98, 1.01],
    temperature: [-9, 6, 22, 33], waterUse: 0.007, nutrientUse: 0.035, maxHeight: 0.2, maxRadius: 0.8,
    crowdingTolerance: 0.75, canopyDensity: 0.32, spreadRate: 0.007, litterRate: 0.005, carpet: true,
  },
  oxalis: {
    id: 'oxalis', name: 'Acederilla', scientific: 'Oxalis acetosella', description: 'Trébol de umbría. De las que menos luz necesitan.',
    growthRate: 0.05, light: [0.02, 0.09, 0.5, 1], soilMoisture: [0.16, 0.42, 0.88, 1.1], airHumidity: [0.35, 0.6, 0.98, 1.01],
    temperature: [-5, 7, 19, 28], waterUse: 0.005, nutrientUse: 0.012, maxHeight: 0.3, maxRadius: 0.36,
    crowdingTolerance: 0.6, canopyDensity: 0.4, spreadRate: 0.002, litterRate: 0.009,
  },
  hartstongue: {
    id: 'hartstongue', name: 'Lengua de ciervo', scientific: 'Asplenium scolopendrium', description: 'Helecho de fronde entera y brillante. Fresco, húmedo y a la sombra.',
    growthRate: 0.035, light: [0.04, 0.14, 0.6, 1.1], soilMoisture: [0.16, 0.42, 0.88, 1.1], airHumidity: [0.35, 0.6, 0.98, 1.01],
    temperature: [-7, 7, 21, 31], waterUse: 0.009, nutrientUse: 0.04, maxHeight: 0.8, maxRadius: 0.62,
    crowdingTolerance: 0.55, canopyDensity: 0.5, spreadRate: 0, litterRate: 0.005,
  },
  sedge: {
    id: 'sedge', name: 'Cárice', scientific: 'Carex sylvatica', description: 'Mata de hojas finas y arqueadas. Resiste el suelo muy húmedo.',
    growthRate: 0.042, light: [0.06, 0.22, 0.95, 1.5], soilMoisture: [0.12, 0.36, 1, 1.28], airHumidity: [0.25, 0.5, 0.98, 1.01],
    temperature: [-9, 6, 22, 34], waterUse: 0.009, nutrientUse: 0.035, maxHeight: 0.75, maxRadius: 0.55,
    crowdingTolerance: 0.6, canopyDensity: 0.35, spreadRate: 0, litterRate: 0.006,
  },
  // Zonas áridas: guardan agua, transpiran de noche y se pudren con el aire saturado.
  cactus: {
    id: 'cactus', name: 'Cactus de bola', scientific: 'Mammillaria sp.', description: 'Tallo globoso lleno de agua. Mucha luz, aire seco y riegos muy espaciados.',
    growthRate: 0.012, light: [0.2, 0.62, 1.7, 2.4], soilMoisture: [0.01, 0.1, 0.42, 0.85], airHumidity: [0, 0.1, 0.65, 0.93],
    temperature: [1, 15, 34, 47], waterUse: 0.0018, nutrientUse: 0.002, maxHeight: 0.42, maxRadius: 0.3,
    crowdingTolerance: 0.6, canopyDensity: 0.6, spreadRate: 0, litterRate: 0.0004, waterStorage: 90, nightStomata: true, prunable: false,
  },
  cereus: {
    id: 'cereus', name: 'Cactus columnar', scientific: 'Cereus sp.', description: 'Columnas acostilladas. Da altura a un paisaje árido y apenas sombra.',
    growthRate: 0.016, light: [0.22, 0.65, 1.8, 2.5], soilMoisture: [0.01, 0.1, 0.45, 0.88], airHumidity: [0, 0.1, 0.68, 0.94],
    temperature: [2, 16, 35, 48], waterUse: 0.0035, nutrientUse: 0.004, maxHeight: 1.6, maxRadius: 0.34,
    crowdingTolerance: 0.65, canopyDensity: 0.35, spreadRate: 0, litterRate: 0.0004, waterStorage: 90, nightStomata: true, prunable: false,
  },
  echeveria: {
    id: 'echeveria', name: 'Echeveria', scientific: 'Echeveria elegans', description: 'Roseta carnosa cubierta de cera azulada. Se estira y palidece sin sol.',
    growthRate: 0.022, light: [0.2, 0.55, 1.5, 2.1], soilMoisture: [0.02, 0.14, 0.48, 0.88], airHumidity: [0, 0.15, 0.68, 0.94],
    temperature: [1, 13, 29, 41], waterUse: 0.0025, nutrientUse: 0.003, maxHeight: 0.24, maxRadius: 0.36,
    crowdingTolerance: 0.5, canopyDensity: 0.6, spreadRate: 0, litterRate: 0.002, waterStorage: 40, nightStomata: true, prunable: false,
  },
  haworthia: {
    id: 'haworthia', name: 'Haworthia', scientific: 'Haworthiopsis attenuata', description: 'Hojas rígidas con bandas blancas. La suculenta que mejor lleva la media sombra.',
    growthRate: 0.018, light: [0.1, 0.32, 1.1, 1.7], soilMoisture: [0.02, 0.15, 0.52, 0.9], airHumidity: [0, 0.15, 0.72, 0.96],
    temperature: [2, 14, 30, 41], waterUse: 0.0022, nutrientUse: 0.003, maxHeight: 0.38, maxRadius: 0.3,
    crowdingTolerance: 0.55, canopyDensity: 0.45, spreadRate: 0, litterRate: 0.002, waterStorage: 45, nightStomata: true, prunable: false,
  },
}

/** Especies a las que daña el aire saturado; en las demás solo frena algo el crecimiento. */
export const dislikesHumidAir = (s: SpeciesSpec): boolean => s.airHumidity[3] < 1
