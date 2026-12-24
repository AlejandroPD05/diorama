import { it } from 'vitest'
import { extremes, survivesExtreme } from './extremes'

it(`120 días de ${extremes[2]![0]} sin valores inválidos`, () => survivesExtreme(extremes[2]!))
