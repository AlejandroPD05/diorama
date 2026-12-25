import { useState } from 'react'
import type { QualityChoice } from '@/state/preferences'
import { qualityOf, useQuality } from '@/state/quality'
import { Dialog } from '../Dialog'
import { Icon } from '../Icon'
import { browserHelp } from './browser'

const CHOICES: { id: QualityChoice; name: string; text: string }[] = [
  { id: 'auto', name: 'Automática', text: 'Se ajusta sola a lo que mueve el equipo.' },
  { id: 'high', name: 'Alta', text: 'Todo el detalle, con brisa y reflejos por las dos caras del cristal.' },
  { id: 'light', name: 'Ligera', text: 'Menos musgo y sin brisa. Solo dibuja cuando algo cambia: gasta mucho menos.' },
]

function Acceleration() {
  const [help] = useState(() => browserHelp(navigator.userAgent, 'brave' in navigator))
  const [copied, setCopied] = useState(false)
  const copy = async (address: string) => {
    try {
      await navigator.clipboard.writeText(address)
      setCopied(true)
    } catch {
      // Sin permiso para el portapapeles, la dirección sigue a la vista y se puede seleccionar.
    }
  }
  return (
    <section className="border-b border-line px-5 py-4">
      <h3 className="font-bold text-clay">Tu tarjeta gráfica no se está usando</h3>
      <p className="mt-1">{help.name === 'tu navegador' ? 'Tu navegador' : help.name} tiene desactivada la aceleración, así que la escena la dibuja el procesador, mucho más despacio. Para arreglarlo:</p>
      <ol className="mt-3 grid list-decimal gap-2 pl-5">
        {help.address && (
          <li>
            Pega esta dirección en la barra de direcciones:
            <span className="mt-1 flex flex-wrap items-center gap-2">
              <code className="rounded-md border border-line bg-panel px-2 py-1.5 select-all">{help.address}</code>
              <button type="button" onClick={() => void copy(help.address!)} className="flex h-9 items-center gap-2 rounded-md border border-line px-3 font-medium hover:border-muted">
                <Icon name="copy" /> <span role="status">{copied ? 'Copiada' : 'Copiar'}</span>
              </button>
            </span>
          </li>
        )}
        <li>{help.address ? 'Activa' : 'Busca en los ajustes y activa'} {help.option}.</li>
        <li>Reinicia el navegador y vuelve a abrir DIORAMA.</li>
      </ol>
      <p className="mt-3 text-[15px] text-muted">Si ya estaba activada, actualiza el controlador de la tarjeta gráfica.</p>
    </section>
  )
}

export function QualityDialog({ onClose }: { onClose: () => void }) {
  const { choice, software, choose } = useQuality()
  const quality = useQuality(qualityOf)
  return (
    <Dialog title="Calidad de la imagen" className="max-h-[calc(100dvh-2rem)] w-[540px]" onClose={onClose}>
      <div className="min-h-0 overflow-y-auto">
        {software && <Acceleration />}
        <fieldset className="grid gap-1 px-3 py-4">
          <legend className="sr-only">Calidad</legend>
          {CHOICES.map(({ id, name, text }) => (
            <label key={id} className="flex cursor-pointer items-start gap-3 rounded-md px-2 py-2 hover:bg-line">
              <input type="radio" name="quality" className="mt-1 size-4 shrink-0 accent-forest" checked={choice === id} onChange={() => choose(id)} />
              <span>
                <span className="block font-bold">{name}{id === 'auto' && choice === 'auto' && <span className="font-normal text-muted"> (ahora, {quality === 'light' ? 'ligera' : 'alta'})</span>}</span>
                <span className="block text-[15px] text-muted">{text}{id === 'high' && software && ' Sin la tarjeta gráfica irá a tirones.'}</span>
              </span>
            </label>
          ))}
        </fieldset>
      </div>
    </Dialog>
  )
}
