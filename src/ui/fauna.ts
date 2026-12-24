import { FAUNA, type FaunaId } from '@/domain/fauna'
import type { FaunaCause } from '@/ecology/types'
import { celsius, percent } from './format'

export const faunaName = (id: unknown): string => (typeof id === 'string' && Object.hasOwn(FAUNA, id) ? FAUNA[id as FaunaId].name : 'Fauna del suelo')

/** Qué frena a una población: `reason` completa una frase; `explain` da la cifra medida donde viven. */
export const FAUNA_CAUSE: Record<FaunaCause, { reason: string; explain: (value: number) => string; remedy: string }> = {
  'dry-soil': { reason: 'humedad en el suelo', explain: (v) => `Respiran a través de la piel y el suelo donde viven está al ${percent(v)} de humedad.`, remedy: 'Riega poco a poco y deja la tapa más cerrada.' },
  flooded: { reason: 'aire en el suelo, que está encharcado', explain: (v) => `El suelo donde viven está encharcado, al ${percent(v)}, y se ahogan.`, remedy: 'Deja de regar y abre la tapa para que se evapore lo que sobra.' },
  'dry-air': { reason: 'humedad en el aire', explain: (v) => `El aire a ras de suelo está al ${percent(v)} y se deshidratan.`, remedy: 'Cierra más la tapa o riega: el agua del suelo humedece el aire.' },
  cold: { reason: 'calor', explain: (v) => `El suelo está a ${celsius(v)} y con frío apenas se reproducen.`, remedy: 'Sube la temperatura de la sala.' },
  heat: { reason: 'fresco: hacía demasiado calor', explain: (v) => `El suelo está a ${celsius(v)}, demasiado para ellos.`, remedy: 'Baja la temperatura de la sala o la intensidad de la luz.' },
  food: { reason: 'comida', explain: () => 'Hay más bocas que restos vegetales y hongos que comer.', remedy: 'No hace falta intervenir: la población se ajusta a lo que hay. Más hojarasca daría para más.' },
}
