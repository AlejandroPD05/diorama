import { PROJECT_MODES, type Mode } from '@/persistence/project'
import { MODES } from './modes'

export function ModePicker({ mode, onPick }: { mode: Mode; onPick: (mode: Mode) => void }) {
  return (
    <div>
      <div role="group" aria-label="Modo de uso" className="flex">
        {PROJECT_MODES.map((id) => (
          <button key={id} type="button" aria-pressed={mode === id} onClick={() => onPick(id)}
            className={`h-9 grow rounded-md px-2 text-[15px] font-medium ${mode === id ? 'bg-ink text-paper' : 'text-muted hover:bg-line hover:text-ink'}`}>
            {MODES[id].name}
          </button>
        ))}
      </div>
      <p className="mt-2 text-[14px] text-muted">{MODES[mode].description}</p>
    </div>
  )
}
