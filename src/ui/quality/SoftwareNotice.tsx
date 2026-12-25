import { useState } from 'react'
import { useQuality } from '@/state/quality'
import { QualityDialog } from './QualityDialog'

/** Aviso de la bienvenida cuando el navegador no usa la tarjeta gráfica: la causa tiene arreglo y la aplicación no puede hacerlo sola. */
export function SoftwareNotice() {
  const [open, setOpen] = useState(false)
  const software = useQuality((s) => s.software)
  if (!software) return null
  return (
    <div className="mt-6 max-w-[24rem] rounded-lg border border-clay bg-panel px-4 py-3">
      <p>Tu navegador no está usando la tarjeta gráfica. El terrario se verá con menos detalle y se moverá peor.</p>
      <button type="button" onClick={() => setOpen(true)} className="mt-1 h-9 font-bold underline underline-offset-4">Cómo arreglarlo</button>
      {open && <QualityDialog onClose={() => setOpen(false)} />}
    </div>
  )
}
