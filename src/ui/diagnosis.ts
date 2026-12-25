import type { Assessment } from '@/ecology'
import { isPrunable } from '@/ecology'
import { BALANCE_HEALTH } from '@/ecology/params'
import type { Diagnosis, DiagnosisKind, FaunaCause, PlantState, Severity } from '@/ecology/types'
import { FAUNA_CAUSE, faunaName } from './fauna'
import { celsius, count, decimal, liters, percent } from './format'
import { plantList, speciesName } from './names'

export const SEVERITY_LABEL: Record<Severity, string> = { info: 'Observación', notice: 'Leve', warning: 'Importante', critical: 'Grave' }

export interface DiagnosisText {
  title: string
  /** Por qué ocurre, con las cifras del modelo. */
  explanation: string
  intervention: string
}

const days = (v: number) => {
  const n = Math.round(v)
  return n < 1 ? 'menos de un día' : n === 1 ? 'un día' : `${n} días`
}

/** Pone en palabras lo que el motor ha encontrado. No añade ningún dato propio. */
export function describeDiagnosis(d: Diagnosis, plants: readonly PlantState[]): DiagnosisText {
  const n = (key: string) => Number(d.data[key])
  const affected = plantList(d.plants, plants)
  const text: Record<DiagnosisKind, () => DiagnosisText> = {
    'light-low': () => {
      const measured = `La más afectada recibe ${decimal(n('value'))} de luz media y su especie pide al menos ${decimal(n('need'))}.`
      if (d.data.cause === 'plants') {
        const tallest = plants.find((p) => p.id === d.data.shader)
        const shader = speciesName(tallest?.species)?.toLowerCase()
        return {
          title: 'La vegetación superior quita luz a la inferior',
          explanation: `Afecta a ${affected}. ${measured} La sombra viene de otras plantas${shader ? `, sobre todo de un ejemplar de ${shader}` : ''}.`,
          intervention: `${tallest && isPrunable(tallest) ? 'Poda' : 'Reduce'} o aparta la planta que da sombra, o lleva la afectada a un claro.`,
        }
      }
      if (d.data.cause === 'objects') {
        return {
          title: 'Una roca o una madera tapa la luz',
          explanation: `Afecta a ${affected}. ${measured}`,
          intervention: 'Aparta el objeto que da sombra o mueve la planta.',
        }
      }
      return {
        title: 'Llega poca luz al recipiente',
        explanation: `Afecta a ${affected}. ${measured} Ni sin sombra tendría bastante.`,
        intervention: 'Sube la intensidad de la luz o las horas de luz.',
      }
    },
    'light-high': () => ({
      title: 'Hay demasiada luz',
      explanation: `Afecta a ${affected}. La más afectada recibe ${decimal(n('value'))} de luz media y su especie tolera bien hasta ${decimal(n('need'))}.`,
      intervention: 'Baja la intensidad o las horas de luz, o colócala a la sombra de otra mayor.',
    }),
    drought: () => ({
      title: 'Falta agua en el sustrato',
      explanation: `Afecta a ${affected}. En las raíces de la más afectada hay un ${percent(n('value'))} de humedad y su especie pide al menos un ${percent(n('need'))}.`,
      intervention: 'Riega poco a poco. Si la tapa está abierta, ciérrala para que el agua no se escape.',
    }),
    waterlogging: () => ({
      title: 'Las raíces están encharcadas',
      explanation: `Afecta a ${affected}. En las raíces de la más afectada hay un ${percent(n('value'))} de humedad y su especie tolera bien hasta un ${percent(n('need'))}.`,
      intervention: 'Deja de regar, retira el agua que sobre en el fondo y abre la tapa para que el suelo se seque.',
    }),
    'dry-air': () => ({
      title: 'El aire está demasiado seco',
      explanation: `Afecta a ${affected}. Junto a la más afectada el aire está al ${percent(n('value'))} y su especie pide al menos un ${percent(n('need'))}.`,
      intervention: 'Cierra más la tapa: el agua que se evapora del suelo volverá a humedecer el aire.',
    }),
    'humid-air': () => ({
      title: 'El aire está demasiado húmedo',
      explanation: `Afecta a ${affected}. Junto a la más afectada el aire está al ${percent(n('value'))} y su especie, de clima árido, tolera bien hasta un ${percent(n('need'))}.`,
      intervention: 'Abre la tapa para que salga la humedad y riega menos.',
    }),
    cold: () => ({
      title: 'Hace demasiado frío',
      explanation: `Afecta a ${affected}. La más afectada está a ${celsius(n('value'))} y su especie prefiere al menos ${celsius(n('need'))}.`,
      intervention: 'Sube la temperatura de la sala.',
    }),
    heat: () => ({
      title: 'Hace demasiado calor',
      explanation: `Afecta a ${affected}. La más afectada está a ${celsius(n('value'))} y su especie prefiere como mucho ${celsius(n('need'))}.`,
      intervention: 'Baja la temperatura de la sala o la intensidad de la luz, que calienta el interior.',
    }),
    nutrients: () => ({
      title: 'El sustrato está empobrecido',
      explanation: `Afecta a ${affected}. Alrededor de las raíces de la más afectada queda un ${percent(n('value'))} de lo que tiene un suelo fértil.`,
      intervention: 'Abona, o deja que se descompongan los restos vegetales.',
    }),
    crowding: () => ({
      title: 'Las plantas se estorban',
      explanation: `Afecta a ${affected}: han crecido hasta solaparse con sus vecinas y compiten por el mismo sitio.`,
      intervention: `${plants.some((p) => d.plants.includes(p.id) && isPrunable(p)) ? 'Pódalas, sepáralas' : 'Sepáralas, reduce su tamaño'} o retira alguna.${d.severity === 'notice' ? ' Mientras estén sanas no rompe el equilibrio.' : ''}`,
    }),
    'soil-drying': () => ({
      title: 'El sustrato se está secando',
      explanation: `Pierde ${percent(n('perDay'))} de humedad al día y va por el ${percent(n('value'))}. A este ritmo lo notará en ${days(n('days'))} la especie más exigente de las que hay: ${speciesName(d.data.species)?.toLowerCase()}.`,
      intervention: 'Riega antes de que falte agua o cierra más la tapa.',
    }),
    'nutrients-falling': () => ({
      title: 'La reserva de nutrientes disminuye',
      explanation: `Las plantas toman más de lo que devuelve la descomposición. Queda un ${percent(n('value'))} de lo que tiene un suelo fértil y escaseará en ${days(n('days'))}.`,
      intervention: 'Abona, o deja que se descompongan los restos vegetales.',
    }),
    'waterlogged-base': () => ({
      title: 'Sobra agua en el fondo',
      explanation: `La capa de drenaje admite ${liters(n('capacity'))} y hay ${liters(n('excess'))} de más, que suben hacia las raíces.`,
      intervention: 'Retírala con el botón que hay bajo el riego y no riegues mientras tanto. Una capa de grava más gruesa admite más.',
    }),
    'fungi-favourable': () => ({
      title: 'Condiciones favorables para los hongos',
      explanation: `La humedad (${percent(n('soil'))}) y la materia orgánica los favorecen en un ${percent(n('share'))} del suelo. ${n('bodies') > 0 ? `Hay ${n('bodies')} ${n('bodies') === 1 ? 'seta' : 'setas'} a la vista.` : 'Aún no han dado setas.'}`,
      intervention: 'No hace falta intervenir: descomponen restos y devuelven nutrientes. Para frenarlos, abre la tapa y riega menos.',
    }),
    'fauna-declining': () => {
      const cause = FAUNA_CAUSE[d.data.cause as FaunaCause]
      return {
        title: 'La fauna del suelo está menguando',
        explanation: `${faunaName(d.data.fauna)}: quedan ${count(n('count'))} y pierden un ${percent(n('perDay'))} al día. ${cause.explain(n('value'))}`,
        intervention: cause.remedy,
      }
    },
    decomposing: () => ({
      title: 'Hay plantas en descomposición',
      explanation: `${affected}, sin vida: sus restos pasan a ser materia orgánica del suelo.`,
      intervention: 'Puedes dejarlas para que abonen el suelo, sustituirlas o eliminarlas.',
    }),
  }
  return text[d.kind]()
}

const SOUND = { health: BALANCE_HEALTH, stability: 0.5 }

/** Frase que resume la situación; null cuando ya hablan los diagnósticos. Las observaciones no son problemas. */
export function verdict(diagnoses: readonly Diagnosis[], plants: readonly PlantState[], { health, stability }: Assessment): string | null {
  if (!plants.length) return 'Sin plantas todavía no hay nada que diagnosticar.'
  if (!plants.some((p) => p.alive)) return 'No queda ninguna planta viva.'
  if (diagnoses.some((d) => d.severity !== 'info')) return null
  return (health ?? 0) >= SOUND.health && (stability ?? 1) >= SOUND.stability
    ? 'El ecosistema presenta condiciones relativamente estables.'
    : 'No hay ningún problema activo, pero el ecosistema aún tiene que recuperarse.'
}

/** La causa ya no se mide, pero hace menos de un día que estaba. */
export const isEasing = (d: Diagnosis, minutes: number): boolean => minutes - d.seen >= 60
