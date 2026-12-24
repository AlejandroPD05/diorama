import type { Tolerance } from './species'

export const FAUNA_IDS = ['springtails', 'isopods'] as const
export type FaunaId = (typeof FAUNA_IDS)[number]

/** Un grupo de la fauna del suelo. Las tasas son por día; las densidades, individuos por dm² de suelo. */
export interface FaunaSpec {
  id: FaunaId
  name: string
  scientific: string
  description: string
  /** Individuos que se sueltan de una vez. */
  dose: number
  /** Población que se considera asentada. */
  settled: number
  /** Densidad máxima que sostiene un suelo ideal. */
  density: number
  birth: number
  /** Mortalidad con un ambiente del todo hostil y sin nada que comer. */
  harm: number
  starvation: number
  /** Humedad del sustrato: [muere, a gusto, a gusto, muere], como en las plantas. */
  soilMoisture: Tolerance
  /** Humedad del aire a ras de suelo por debajo de la que sufre y a partir de la que está a gusto. */
  airHumidity: readonly [number, number]
  temperature: Tolerance
  /** Materia orgánica (unidades/dm²) que apenas alimenta y la que sacia. */
  litter: readonly [number, number]
  /** Parte de la dieta que pueden cubrir los hongos (0–1). */
  fungivory: number
  /** Velocidad con la que se reparte por el suelo (1/día). */
  mobility: number
  /** Cuánto acelera la descomposición a la densidad máxima. */
  decomposition: number
  /** Cuánto frena a los hongos a la densidad máxima (1/día). */
  grazing: number
}

export const FAUNA: Record<FaunaId, FaunaSpec> = {
  springtails: {
    id: 'springtails', name: 'Colémbolos', scientific: 'Folsomia candida', description: 'Diminutos y blancos. Comen hongos y restos: mantienen el moho a raya.',
    dose: 50, settled: 200, density: 120, birth: 0.2, harm: 0.55, starvation: 0.09,
    soilMoisture: [0.12, 0.42, 1.05, 1.3], airHumidity: [0.35, 0.7], temperature: [1, 12, 26, 36],
    litter: [0.05, 1.6], fungivory: 0.65, mobility: 2.5, decomposition: 0.7, grazing: 0.14,
  },
  isopods: {
    id: 'isopods', name: 'Cochinillas', scientific: 'Trichorhina tomentosa', description: 'Cochinillas enanas de la humedad. Trituran la hojarasca y devuelven nutrientes.',
    dose: 10, settled: 20, density: 7, birth: 0.08, harm: 0.4, starvation: 0.03,
    soilMoisture: [0.15, 0.45, 1, 1.25], airHumidity: [0.45, 0.78], temperature: [4, 16, 28, 37],
    litter: [0.05, 0.9], fungivory: 0.15, mobility: 5, decomposition: 1.4, grazing: 0.02,
  },
}
