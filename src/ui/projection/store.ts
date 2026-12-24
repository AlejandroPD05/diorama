import { create } from 'zustand'

/** Lo que se está preguntando. Se conserva al cerrar el diálogo. */
export type Question = 'stop-watering' | 'water' | 'temperature' | 'light' | 'ventilation'

interface Form {
  question: Question
  days: number
  /** ml por riego y días entre riegos. */
  amount: number
  every: number
  /** Null: parte del valor que haya ahora. */
  temperature: number | null
  light: number | null
  ventilation: number | null
}

export const useForm = create<Form>()(() => ({ question: 'stop-watering', days: 20, amount: 100, every: 3, temperature: null, light: null, ventilation: null }))
