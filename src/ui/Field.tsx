import { useState } from 'react'
import { clamp } from '@/core/math'

interface Props {
  label: string
  unit?: string
  /** Valor en la unidad que se muestra. */
  value: number
  min: number
  max: number
  step: number
  /** Sin regleta: solo el campo numérico. */
  compact?: boolean
  onChange: (value: number) => void
}

const format = (v: number, step: number) => v.toFixed(step < 0.1 ? 2 : step < 1 ? 1 : 0).replace('.', ',').replace(/^-0(,0+)?$/, '0$1')

/** Regleta con campo numérico. Lo escrito se aplica al salir o con Intro; lo que no es un número se descarta. */
export function Field({ label, unit = '', value, min, max, step, compact, onChange }: Props) {
  const [text, setText] = useState<string | null>(null)
  const commit = () => {
    if (text === null) return
    const typed = parseFloat(text.replace(',', '.'))
    setText(null)
    if (Number.isFinite(typed) && format(typed, step) !== format(value, step)) onChange(clamp(typed, min, max))
  }
  return (
    <div>
      <div className="flex items-center justify-between gap-2 text-muted">
        <span aria-hidden="true">{label}</span>
        <span className="flex items-baseline gap-1">
          <input type="text" inputMode="decimal" aria-label={`${label}, valor`} value={text ?? format(value, step)}
            onFocus={(e) => e.currentTarget.select()} onChange={(e) => setText(e.target.value)} onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commit()
              else if (e.key === 'Escape') {
                e.stopPropagation()
                setText(null)
              }
            }}
            className="tabular h-7 w-16 rounded border border-transparent bg-transparent px-1.5 text-right font-bold text-ink hover:border-line focus:border-muted" />
          <span className="w-5">{unit}</span>
        </span>
      </div>
      {!compact && <input type="range" aria-label={label} min={min} max={max} step={step} value={clamp(value, min, max)} onChange={(e) => onChange(Number(e.target.value))} />}
    </div>
  )
}
