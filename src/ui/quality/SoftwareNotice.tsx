import { useRef, useState } from 'react'
import { loadPreferences, savePreferences } from '@/state/preferences'
import { qualityOf, useQuality } from '@/state/quality'
import { QualityDialog } from './QualityDialog'

const action = 'mr-4 h-7 font-medium underline underline-offset-4 hover:text-ink'

/** Una línea de la bienvenida que dice cómo se dibuja la escena sin tarjeta gráfica. Se lee una vez y no vuelve. */
export function SoftwareNotice() {
  const line = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [seen, setSeen] = useState(() => loadPreferences().softwareNoticeSeen)
  const software = useQuality((s) => s.software)
  const quality = useQuality(qualityOf)
  if (!software || seen) return null
  const dismiss = () => {
    savePreferences({ softwareNoticeSeen: true })
    // El botón desaparece: el foco sigue en la primera opción de la bienvenida.
    line.current?.nextElementSibling?.querySelector('button')?.focus()
    setSeen(true)
  }
  return (
    <div ref={line} className="mt-4 max-w-[26rem] text-[15px] leading-6 text-muted">
      <p>Dibujando con el procesador, en calidad {quality === 'light' ? 'ligera' : 'alta'}.</p>
      <button type="button" onClick={() => setOpen(true)} className={action}>Más información</button>
      <button type="button" onClick={dismiss} className={action}>Entendido</button>
      {open && <QualityDialog onClose={() => setOpen(false)} />}
    </div>
  )
}
