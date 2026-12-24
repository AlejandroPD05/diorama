import { type CalibrationError, type CalibrationFactors, MAGNITUDES, type Magnitude } from '@/domain/calibration'
import type { ReadingsProblem } from '@/domain/readings'
import type { CalibrationResult } from '@/ecology/calibration'
import { celsius, percent } from '../format'

export const MAGNITUDE_NAME: Record<Magnitude, string> = { temperature: 'Temperatura', humidity: 'Humedad del aire', soil: 'Humedad del sustrato' }
export const formatMagnitude: Record<Magnitude, (v: number) => string> = { temperature: celsius, humidity: percent, soil: percent }

export const PROBLEM: Record<ReadingsProblem, string> = {
  empty: 'El archivo no tiene lecturas.',
  'no-date': 'No encuentro la columna de la fecha. La primera fila debe llevar los nombres de las columnas.',
  'no-values': 'No encuentro ninguna columna de temperatura o humedad. La primera fila debe llevar los nombres de las columnas.',
}

/** «un 40 % más» o «3,2 veces más»: a partir del doble, el porcentaje ya no se entiende. */
function ratio(f: number): string {
  if (f >= 2) return `${f.toLocaleString('es-ES', { maximumFractionDigits: 1 })} veces lo que supone`
  return `un ${percent(Math.abs(f - 1))} ${f > 1 ? 'más' : 'menos'} de lo que supone`
}

/** En qué se diferencia el terrario medido del modelo general. Lo que apenas cambia no se cuenta. */
export function describeFactors({ warming, evaporation, leakage, roomOffset }: CalibrationFactors): string[] {
  const changed = (f: number) => Math.abs(Math.log(f)) > 0.07
  return [
    ...(Math.abs(roomOffset) > 0.2 ? [`La sala está ${celsius(Math.abs(roomOffset))} más ${roomOffset > 0 ? 'cálida' : 'fría'} de lo que has indicado.`] : []),
    ...(changed(warming) ? [`La luz lo calienta ${ratio(warming)} el modelo.`] : []),
    ...(changed(evaporation) ? [`Se evapora ${ratio(evaporation)} el modelo.`] : []),
    ...(changed(leakage) ? [`Por la tapa escapa ${ratio(leakage)} el modelo.`] : []),
  ]
}

export const measuredIn = (e: CalibrationError): Magnitude[] => MAGNITUDES.filter((m) => e[m] !== null)

export const verdict = (r: Pick<CalibrationResult, 'useless'>): string =>
  r.useless ? 'El modelo ya se acercaba a tus lecturas todo lo que puede: ajustarlo no aporta nada.' : 'El modelo ajustado se acerca más a tu terrario.'
