import { useSound } from '@/state/sound'
import { Icon } from './Icon'

export function SoundButton({ className }: { className: string }) {
  const { on, toggle } = useSound()
  return (
    <button type="button" className={className} onClick={toggle} aria-pressed={on} aria-label="Sonido ambiental" title={on ? 'Quitar el sonido' : 'Escuchar el terrario'}>
      <Icon name={on ? 'sound' : 'mute'} />
    </button>
  )
}
