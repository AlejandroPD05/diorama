import type { PlantSpeciesId, RockVariant, SubstrateMaterial, WoodVariant } from '@/domain/types'
import { type AdjustableMetric, MINUTES_PER_DAY, STEP_MINUTES } from './types'

/**
 * Constantes ajustables del modelo. Son valores de diseño plausibles, no mediciones.
 * Convenio: L = litros, dm² de planta, hPa para presiones de vapor, «día» = 1440 min simulados.
 * Las tasas por día se convierten a tasa por paso con DT_DAY.
 */

/** Duración del paso en días. */
export const DT_DAY = STEP_MINUTES / MINUTES_PER_DAY

/** Factor de relajación exponencial exacta para una constante de tiempo en horas (estable con cualquier paso). */
export const relaxation = (tauHours: number): number => 1 - Math.exp(-STEP_MINUTES / 60 / tauHours)

// ---------------------------------------------------------------------------- Sustrato

export interface MaterialSpec {
  /** Agua retenida contra la gravedad (L por dm³). */
  retention: number
  /** Huecos grandes que almacenan agua libre de drenaje (L por dm³). */
  drainage: number
  /** Nutrientes disponibles iniciales (unidades por dm³). */
  fertility: number
  /** Materia orgánica aún sin descomponer inicial (unidades por dm³). */
  organic: number
}

/** Órdenes de magnitud de capacidad de campo: la grava casi no retiene; la turba, más de la mitad de su volumen. */
export const MATERIALS: Record<SubstrateMaterial, MaterialSpec> = {
  gravel: { retention: 0.04, drainage: 0.35, fertility: 0, organic: 0 },
  sand: { retention: 0.15, drainage: 0.1, fertility: 0.3, organic: 0 },
  organic: { retention: 0.55, drainage: 0.02, fertility: 11, organic: 4 },
  soil: { retention: 0.4, drainage: 0.02, fertility: 6, organic: 1.1 },
}

/** Fracción mínima del espesor nominal que conserva una celda excavada (evita capacidades negativas). */
export const MIN_THICKNESS_FRACTION = 0.25
/** Saturación máxima respecto a la capacidad de campo: por encima no quedan poros. */
export const MAX_SATURATION = 1.3
/** Densidad de nutrientes considerada fértil (unidades por dm²): da 1 en la escala relativa. */
export const FERTILE_DENSITY = 3
/** Variación espacial inicial de materia orgánica y humedad (± fracción). */
export const INITIAL_ORGANIC_VARIATION = 0.45
export const INITIAL_MOISTURE_VARIATION = 0.08

// ---------------------------------------------------------------------------- Estado inicial

export const INITIAL_HUMIDITY = 0.78
/** Fracción del volumen de drenaje ocupada al empezar. */
export const INITIAL_DRAINAGE_FILL = 0.15
/** Película inicial en el cristal con la tapa cerrada (L/dm²). */
export const INITIAL_FILM = 0.00005
export const INITIAL_START_MINUTES = 8 * 60
export const INITIAL_PLANT_SIZE = 0.4
export const INITIAL_PLANT_HEALTH = 0.9
export const INITIAL_FUNGI = 0.03
/** Humedad con la que llega el sustrato que añade el usuario (fracción de capacidad). */
export const ADDED_SUBSTRATE_SATURATION = 0.5

// ---------------------------------------------------------------------------- Luz

/** Transmisión del vidrio limpio en incidencia media. */
export const GLASS_TRANSMISSION = 0.88
/** Ventana de la media móvil de luz (h). */
export const LIGHT_AVERAGE_HOURS = 24
/**
 * La media móvil se expresa como luz media de un día de 12 h para poder compararla con los rangos
 * de `SpeciesSpec.light` («luz diurna media»): con más horas de luz sube, con menos baja.
 */
export const LIGHT_REFERENCE_HOURS = 12
/** Diferencia de altura (dm) en la que un vecino pasa de no dar sombra a darla por completo. */
export const SHADE_HEIGHT_RANGE = 0.25
/** Opacidad que conserva una copa sin salud, respecto a una sana. */
export const WILTED_OPACITY = 0.4

/** Bulto aproximado de rocas y maderas a escala 1: radio y altura en dm, opacidad 0–1. */
export interface ObstacleSpec {
  radius: number
  height: number
  opacity: number
  /** Hojarasca leñosa que aporta al suelo que cubre (unidades/dm²/día). */
  litter: number
}
export const OBSTACLES: Record<RockVariant | WoodVariant, ObstacleSpec> = {
  boulder: { radius: 0.38, height: 0.45, opacity: 0.9, litter: 0 },
  slab: { radius: 0.42, height: 0.2, opacity: 0.85, litter: 0 },
  pebbles: { radius: 0.3, height: 0.06, opacity: 0.35, litter: 0 },
  trunk: { radius: 0.32, height: 1, opacity: 0.6, litter: 0.03 },
  branch: { radius: 0.4, height: 0.3, opacity: 0.3, litter: 0.02 },
  roots: { radius: 0.42, height: 0.4, opacity: 0.45, litter: 0.025 },
}
/** Materia orgánica inicial extra bajo la madera (unidades/dm²). */
export const WOOD_INITIAL_ORGANIC = 0.7

// ---------------------------------------------------------------------------- Clima

/** Hora de máxima temperatura de la habitación. */
export const ROOM_WARMEST_HOUR = 15.5
/** Humedad relativa de la habitación: interior doméstico templado. */
export const ROOM_HUMIDITY = 0.45
/** Calentamiento del aire interior con luz 1 y tapa cerrada (°C). */
export const GREENHOUSE_GAIN = 3.2
/** Inercias térmicas (h). El sustrato húmedo tarda mucho más que el aire y el vidrio: de ahí el rocío nocturno. */
export const AIR_TAU_HOURS = 0.6
export const GLASS_TAU_HOURS = 0.5
export const SOIL_TAU_HOURS = 4
/** Peso del aire interior (frente a la habitación) en la temperatura del cristal. */
export const GLASS_INNER_WEIGHT = 0.4
/** Calor absorbido por el vidrio con luz 1 (°C). */
export const GLASS_SOLAR_GAIN = 2.2
/** Enfriamiento radiativo del vidrio a oscuras (°C). */
export const GLASS_NIGHT_COOLING = 1
/** Calentamiento del suelo con luz 1 a ras de suelo (°C). */
export const SOIL_SUN_GAIN = 3
/** Enfriamiento por evaporación de un suelo saturado bajo aire totalmente seco (°C). */
export const SOIL_EVAPORATIVE_COOLING = 3.5

// ---------------------------------------------------------------------------- Vapor

/** Conductancias de vapor (L por dm², día y hPa). ~1 mm/día con 9 hPa de déficit: aire interior en calma. */
export const SOIL_CONDUCTANCE = 0.0011
export const POND_CONDUCTANCE = 0.0013
export const GLASS_CONDUCTANCE = 0.0014
/** Intercambio con la habitación con la tapa totalmente abierta (L por día y hPa). */
export const VENTILATION_CONDUCTANCE = 0.015
/** Aumento de la evaporación superficial por la corriente de aire con la tapa abierta. */
export const VENTILATION_STIRRING = 0.8
/** Saturación del suelo a partir de la cual evapora como una superficie mojada. */
export const EVAPORATION_WET_SATURATION = 0.75
/** Freno a la evaporación del suelo bajo cobertura vegetal completa. */
export const COVER_EVAPORATION_SHELTER = 0.45
/** Déficit de presión de vapor del «aire seco» al que se refiere SpeciesSpec.waterUse (hPa). */
export const TRANSPIRATION_VPD = 15
/** Apertura estomática mínima de noche y luz de copa con la que se abren del todo. */
export const STOMATA_NIGHT = 0.12
export const STOMATA_FULL_LIGHT = 0.5
/** Fracción máxima del agua de una celda que puede tomar un consumidor en un paso. */
export const MAX_DRAW_FRACTION = 0.02
/** Mezcla del vapor que sale del suelo con el aire que lo toca (humedad local). */
export const LOCAL_HUMIDITY_COUPLING = 0.35

// ---------------------------------------------------------------------------- Cristal

/** Película que da vaho visible: a esta densidad la representación vale 1 − 1/e (L/dm²). */
export const FILM_VISIBLE = 0.00013
/** Película que el vidrio sujeta antes de escurrir (L/dm²). */
export const FILM_HOLD = 0.00025
/** Fracción por paso que escurre del exceso, y goteo lento del resto. */
export const RUNOFF_RATE = 0.12
export const DRIP_RATE = 0.004
/** Parte del agua devuelta que baja pegada a la pared; el resto cae repartida. */
export const EDGE_RETURN_SHARE = 0.72
/** Anchura de la banda que recibe el agua de la pared (dm). */
export const EDGE_RETURN_WIDTH = 0.2

// ---------------------------------------------------------------------------- Hidráulica

/** Fracción por paso del exceso sobre la capacidad que percola al drenaje. */
export const PERCOLATION_RATE = 0.12
/** Ascenso capilar (fracción de capacidad y día por unidad de déficit) y saturación en la que cesa. */
export const CAPILLARY_RATE = 0.35
export const CAPILLARY_TARGET = 0.7
/** Reflujo por paso cuando el drenaje rebosa. */
export const BACKFLOW_RATE = 0.1
/** Difusión lateral entre celdas vecinas (fracción de capacidad por paso y unidad de diferencia). */
export const LATERAL_RATE = 0.006
/** Saturación equivalente a 1 dm de desnivel: sesgo suave cuesta abajo. */
export const DOWNHILL_BIAS = 0.2
/** Fracción máxima del agua de la celda de origen que se mueve por cara y paso. */
export const LATERAL_MAX_FRACTION = 0.1

/** Profundidad media efectiva de una zona de agua (dm). */
export const POND_DEPTH = 0.14
/** Intercambio lateral estanque–suelo (fracción de la capacidad del estanque por día). */
export const POND_SEEP_RATE = 0.04
/** Saturación del suelo en equilibrio con un estanque lleno. */
export const POND_EQUILIBRIUM = 0.85
/** Reposición desde el drenaje (fracción del vacío por día). */
export const POND_REFILL_RATE = 0.6

// ---------------------------------------------------------------------------- Nutrientes

/** Descomposición a 22 °C y humedad óptima, sin hongos (fracción/día). */
export const DECOMPOSITION_RATE = 0.022
/** Aceleración con biomasa fúngica 1. */
export const FUNGAL_DECOMPOSITION = 2.5
/** Fracción de lo descompuesto que vuelve como nutriente; el resto se pierde como CO₂ o humus estable. */
export const MINERALIZATION = 0.6
/** Concentración relativa a la que la absorción cae a la mitad. */
export const NUTRIENT_HALF_SATURATION = 0.08
/** Respuesta mínima sin nutrientes: las reservas propias evitan una muerte rápida. */
export const NUTRIENT_RESERVE = 0.15
/** Parte de la demanda de nutrientes que es mantenimiento y no crecimiento. */
export const NUTRIENT_MAINTENANCE = 0.3
export const MAX_UPTAKE_FRACTION = 0.02

// ---------------------------------------------------------------------------- Plantas

/** Unidades de biomasa por dm² de copa y √dm de altura. */
export const BIOMASS_DENSITY = 8
/** Radio de raíces respecto al radio máximo de copa, y mínimo absoluto (dm). */
export const ROOT_RADIUS_FACTOR = 0.75
export const MIN_ROOT_RADIUS = 0.15
/** Colonización lateral máxima a escala 1 (dm). */
export const MAX_SPREAD = 0.35
/** Horas de respuesta de la turgencia al perder y al recuperar agua. */
export const HYDRATION_LOSS_HOURS = 14
export const HYDRATION_GAIN_HOURS = 5
/** Pérdida de turgencia por aire totalmente seco. */
export const DRY_AIR_WILT = 0.25
/** Velocidad base con la que la salud sigue a las condiciones (1/día). */
export const HEALTH_RATE = 0.1
/** Multiplicador extra de esa velocidad con turgencia nula. */
export const WILT_DAMAGE = 2
/** Diferencia individual (±) en la velocidad con la que la salud responde. */
export const HEALTH_VARIATION = 0.2
/** Respuesta mínima con la que una planta conserva toda la salud. */
export const HEALTHY_RESPONSE = 0.65
/** Objetivo de salud con respuesta nula: negativo para que la muerte llegue en tiempo finito. */
export const LETHAL_TARGET = -0.35
/** Peso de los factores no limitantes en el Liebig suavizado. */
export const COLIMITATION = 0.45
/** Por debajo de esta salud la planta pierde tejido, y a qué ritmo máximo (fracción/día). */
export const DIEBACK_HEALTH = 0.35
export const DIEBACK_RATE = 0.02
/** Hojarasca extra de una planta sin salud (múltiplo de litterRate). */
export const STRESS_LITTER = 3
/** Constante de tiempo de la descomposición de una planta muerta (días): ~5 % de tamaño a los 18. */
export const CORPSE_TAU_DAYS = 6
/** Tamaño por debajo del cual una planta muerta cuenta como resto. */
export const REMAINS_SIZE = 0.05
/** Poda: lo que conserva de tamaño y de extensión lateral, y tamaño por debajo del cual no hay nada que cortar. */
export const PRUNE = { size: 0.65, spread: 0.35, above: 0.4 } as const
export const MIN_PLANT_SIZE = 0.02
/** El aire casi saturado frena algo la transpiración útil; nunca más que esto. */
export const HUMID_AIR_PENALTY = 0.15
/** El aire saturado pudre despacio a las suculentas: aun en el peor caso aguantan cerca de un mes. */
export const HUMID_AIR_HARM = 0.85
/** Tensión a partir de la cual se declara un factor limitante. */
export const LIMITING_THRESHOLD = 0.1

/** Solape con vecinos que cualquier planta tolera sin efecto. */
export const FREE_CROWDING = 0.25

/** Hojas emitidas al alcanzar el tamaño máximo. El musgo y los cactus no tienen hojas contables. */
export const LEAVES_AT_FULL_SIZE: Record<PlantSpeciesId, number> = {
  moss: 0, fern: 26, fittonia: 30, creeper: 48, broadleaf: 22, climber: 18, ivy: 40, oxalis: 28, hartstongue: 16, sedge: 44,
  cactus: 0, cereus: 0, echeveria: 42, haworthia: 30,
}
/** Salud mínima para emitir hoja nueva. */
export const LEAF_MIN_HEALTH = 0.5

// ---------------------------------------------------------------------------- Hongos

/** Crecimiento, muerte e inóculo de esporas de la biomasa fúngica (1/día). */
export const FUNGI_GROWTH = 0.5
export const FUNGI_DEATH = 0.16
export const FUNGI_SPORES = 0.012
/** Umbrales [nada, óptimo] de humedad del suelo (saturación) y materia orgánica (unidades/dm²). */
export const FUNGI_MOISTURE: readonly [number, number] = [0.3, 0.55]
export const FUNGI_ORGANIC: readonly [number, number] = [0.35, 1.2]
/** Luz a ras de suelo [sin efecto, inhibición total]. */
export const FUNGI_LIGHT: readonly [number, number] = [0.2, 0.75]
/** Temperatura [mín., óptimo inferior, óptimo superior, máx.] (°C). */
export const FUNGI_TEMPERATURE: readonly [number, number, number, number] = [5, 14, 27, 35]
/** Biomasa que permite fructificar, y biomasa por debajo de la cual las setas se marchitan. */
export const FRUITING_BIOMASS = 0.5
export const FRUITING_FADE = 0.35
/** Fructificaciones por celda y día con biomasa 1. */
export const FRUITING_RATE = 0.014
export const MAX_FUNGUS_BODIES = 24
export const MAX_BODIES_PER_CELL = 2
export const BODY_GROWTH = 0.45
export const BODY_FADE = 0.2
/** Vida de una seta antes de marchitarse aunque siga habiendo alimento (días): base + variación. */
export const BODY_LIFE_DAYS = 9
export const BODY_LIFE_VARIATION = 8

// ---------------------------------------------------------------------------- Fauna del suelo (lo de cada grupo, en domain/fauna.ts)

/** Biomasa de hongos que apenas alimenta y la que sacia a quien los come. */
export const FAUNA_FUNGI: readonly [number, number] = [0.02, 0.3]
/** Atractivo mínimo de una zona hostil: siempre queda algún animal de paso. */
export const FAUNA_HIDEOUT = 0.08

// ---------------------------------------------------------------------------- Sucesos

export const EVENT_CAPACITY = 400
/** Riegos separados menos de esto se funden en un solo suceso (min). */
export const WATERING_MERGE_MINUTES = 60
/** Dosis de riego que se ofrecen (L). */
export const DOSE = { step: 0.02, max: 0.4 }
export const FUNGI_EVENT_COOLDOWN = MINUTES_PER_DAY
export const LEAF_EVENT_COOLDOWN = MINUTES_PER_DAY
export const DETERIORATION_EVENT_COOLDOWN = 4 * MINUTES_PER_DAY
export const CONDENSATION_EVENT_COOLDOWN = 3 * MINUTES_PER_DAY
/** Salud que, al cruzarse hacia abajo, se registra como deterioro. */
export const DETERIORATION_LEVELS: readonly number[] = [0.6, 0.3]
/** Vaho visible que cuenta como inicio de condensación. */
export const CONDENSATION_EVENT_LEVEL = 0.3

/** Umbrales [bajo, alto] y margen de histéresis para avisos ambientales. */
export const ENVIRONMENT_LEVELS = {
  humidity: { low: 0.5, high: 0.97, margin: 0.04 },
  temperature: { low: 14, high: 28, margin: 1 },
  soil: { low: 0.3, high: 1, margin: 0.04 },
} as const
/** Hora más fresca y húmeda, y hora más cálida y seca: ver events.ts. */
export const COOL_SAMPLE_HOUR = 6
export const WARM_SAMPLE_HOUR = 15

// ---------------------------------------------------------------------------- Diagnósticos

/** Tensión con la que una planta entra en un diagnóstico y con la que sale de él. */
export const NOTABLE_STRESS = { enter: 0.3, leave: 0.2 } as const
/** Tiempo que un diagnóstico de planta sigue a la vista sin su causa (min): la luz, el calor y el aire seco van y vienen cada día. */
export const DIAGNOSIS_LINGER = MINUTES_PER_DAY
/** Una planta afectada basta para subir la gravedad: por su tensión o por la salud que le queda. */
export const SEVERITY = { warning: { stress: 0.55, health: 0.55 }, critical: { stress: 0.85, health: 0.3 } } as const
/** Suelo que se seca: ventana (h), pérdida diaria de saturación y días que faltan para que se note. */
export const DRYING = { window: 24, enter: 0.02, leave: 0.01, days: 7, daysLeave: 9 } as const
/** Suelo que se empobrece: ventana y mínimo de datos (h), pérdida diaria, nivel de escasez y días hasta él. */
export const IMPOVERISHING = { window: 168, minimum: 72, perDay: 0.002, scarce: 0.25, days: 45, daysLeave: 55 } as const
/** Agua libre por encima del drenaje que se considera exceso (L). */
export const FLOOD_MARGIN = 0.02
/** El aviso se retira al bajar de aquí (L). El botón de retirarla sigue activo algo más, para que nunca remita a un botón apagado. */
export const FLOOD_LEAVE = 0.005
/** Pérdida diaria de población con la que la fauna entra en un diagnóstico y con la que sale. */
export const FAUNA_DECLINE = { enter: 0.03, leave: 0.01 } as const
/** Fracción del suelo con hongos capaces de fructificar. */
export const FUNGI_SHARE = { enter: 0.1, leave: 0.05 } as const

// ---------------------------------------------------------------------------- Equilibrio e intervenciones

/** Salud media mínima para hablar de equilibrio. */
export const BALANCE_HEALTH = 0.7
/** Días de equilibrio que se anotan en el registro. */
export const BALANCE_MILESTONES: readonly number[] = [7, 30, 90, 180, 365]
/** Rachas más cortas se pierden sin anotarlo (h). */
export const BALANCE_LOSS_HOURS = 72
/** Intervalo en el que se puede fijar cada magnitud. */
export const ADJUSTABLE: Record<AdjustableMetric, readonly [number, number]> = { soil: [0, 1.2], nutrients: [0, 1.5] }
/** Fuerza del humidificador respecto a los demás flujos de vapor: con 100 el aire queda a menos de un 1 % del objetivo. */
export const HUMIDIFIER_STRENGTH = 100
