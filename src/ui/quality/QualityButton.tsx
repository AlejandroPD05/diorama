import { useState } from 'react'
import { useQuality } from '@/state/quality'
import { Icon } from '../Icon'
import { QualityDialog } from './QualityDialog'

export function QualityButton({ className }: { className: string }) {
  const [open, setOpen] = useState(false)
  const software = useQuality((s) => s.software)
  return (
    <>
      <button type="button" className={`${className} relative`} onClick={() => setOpen(true)} aria-label={software ? 'Calidad de la imagen: la tarjeta gráfica no se está usando' : 'Calidad de la imagen'} title="Calidad de la imagen">
        <Icon name="gauge" />
        {software && <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-clay" />}
      </button>
      {open && <QualityDialog onClose={() => setOpen(false)} />}
    </>
  )
}
