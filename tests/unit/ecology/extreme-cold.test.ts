import { it } from 'vitest'
import { extremes, survivesExtreme } from './extremes'

it(`120 días de ${extremes[1]![0]} sin valores inválidos`, () => survivesExtreme(extremes[1]!))
