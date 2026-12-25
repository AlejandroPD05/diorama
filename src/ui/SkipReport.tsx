import type { MouseEvent } from 'react'
import { useEditor } from '@/state/editor'
import { useSkip } from '@/state/skip'
import { useStudio } from '@/state/studio'
import { Icon } from './Icon'
import { describeSkip } from './skip'

const action = 'h-9 rounded-md px-3 font-bold hover:bg-line'

/** Los botones desaparecen al pulsarlos: el foco pasa al mando del tiempo, el primero de la barra. */
const refocus = (e: MouseEvent<HTMLElement>) => e.currentTarget.closest('section')?.querySelector('button')?.focus()

/** Qué ha pasado en el último salto y, si se ha detenido, qué hacer. En pantallas estrechas es la primera fila de la barra. */
export function SkipReport({ onOpenHistory }: { onOpenHistory: () => void }) {
  const report = useSkip((s) => s.report)
  const dismiss = useSkip((s) => s.dismiss)
  const continueSkip = useStudio((s) => s.continueSkip)
  const plant = useStudio((s) => s.design.elements.find((e) => e.id === report?.stop?.plant)?.id)
  const select = useEditor((s) => s.select)
  return (
    <div data-skip-report className={report ? 'flex items-start gap-2 max-studio:order-first max-studio:basis-full max-studio:border-b max-studio:border-line max-studio:pb-1 studio:absolute studio:bottom-full studio:left-1/2 studio:mb-2 studio:w-max studio:max-w-[min(34rem,calc(100vw-43rem))] studio:-translate-x-1/2 studio:rounded-lg studio:bg-panel studio:py-1 studio:pr-1 studio:pl-4' : 'sr-only'}>
      <div className={report ? 'min-w-0 grow py-2' : ''}>
        <p role="status">{report ? describeSkip(report) : ''}</p>
        {report?.stop && (
          <div className="-mx-3 flex flex-wrap">
            {report.remaining > 0 && (
              <button type="button" className={action} onClick={(e) => {
                refocus(e)
                continueSkip()
              }}>Seguir</button>
            )}
            {plant && <button type="button" className={action} onClick={() => select(plant)}>Ver la planta</button>}
            <button type="button" className={action} onClick={onOpenHistory}>Ver sucesos</button>
          </div>
        )}
      </div>
      {report && (
        <button type="button" aria-label="Cerrar el resumen" className="grid size-10 shrink-0 place-items-center rounded-md hover:bg-line" onClick={(e) => {
          refocus(e)
          dismiss()
        }}><Icon name="close" className="size-4" /></button>
      )}
    </div>
  )
}
