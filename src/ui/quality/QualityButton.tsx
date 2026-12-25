import { useState } from 'react'
import { Icon } from '../Icon'
import { QualityDialog } from './QualityDialog'

export function QualityButton({ className }: { className: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)} aria-label="Calidad de la imagen" title="Calidad de la imagen">
        <Icon name="gauge" />
      </button>
      {open && <QualityDialog onClose={() => setOpen(false)} />}
    </>
  )
}
