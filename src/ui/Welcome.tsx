import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import { useRef, useState } from 'react'
import { BIOME_IDS, BIOMES, type BiomeId } from '@/domain/biomes'
import { CONTAINERS } from '@/domain/containers'
import type { ContainerKind } from '@/domain/types'
import type { Mode } from '@/persistence/project'
import { useProjects } from '@/state/projects'
import { ContainerShape } from './ContainerShape'
import { Icon } from './Icon'
import { ModePicker } from './modes/ModePicker'
import { ImportButton } from './projects/ImportButton'
import { SoftwareNotice } from './quality/SoftwareNotice'

const KINDS = Object.keys(CONTAINERS) as ContainerKind[]
const option = 'flex min-h-14 w-full items-center gap-3 rounded-lg px-5 py-3 text-left text-[18px] font-bold active:translate-y-px'
const minor = 'h-11 rounded-md px-3 font-medium text-muted hover:text-ink'

export function Welcome({ onOpenProjects }: { onOpenProjects: () => void }) {
  const root = useRef<HTMLDivElement>(null)
  const resumable = useProjects((s) => s.resumable)
  const hasProjects = useProjects((s) => s.hasProjects)
  const problem = useProjects((s) => s.problem)
  const shared = useProjects((s) => s.shared)
  const { createEmpty, openDemo, open, openShared } = useProjects.getState()
  const [choosing, setChoosing] = useState(false)
  const [mode, setMode] = useState<Mode>('ecosystem')
  const [biome, setBiome] = useState<BiomeId>('tropical')

  useGSAP(() => {
    gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
      // Opacidad y no visibilidad: lo oculto perdería el foco inicial.
      gsap.from('[data-rise]', { y: 18, opacity: 0, duration: 0.7, ease: 'power3.out', stagger: 0.07 })
    })
  }, { scope: root })

  return (
    <div ref={root} className="absolute inset-0 z-20 flex overflow-y-auto welcome-veil">
      <div className="my-auto w-full max-w-[34rem] px-8 py-10 max-md:bg-paper/90 md:pl-[max(2rem,7vw)]">
        <h1 data-rise className="text-[clamp(2.6rem,5vw,4.2rem)] leading-none font-bold tracking-[0.2em]">DIORAMA</h1>
        <p data-rise className="mt-5 max-w-[26rem] font-serif text-[22px] leading-snug text-muted">
          Construye un bosque bajo cristal y mira cómo el agua, la luz y las plantas se las arreglan entre ellas.
        </p>
        <SoftwareNotice />
        <div className="mt-9 grid max-w-[24rem] grid-cols-1 gap-2.5">
          {shared && (
            <button type="button" autoFocus onClick={openShared} className={`${option} bg-forest text-on-forest hover:opacity-90`}>
              <Icon name="link" />
              <span className="min-w-0">
                <span className="block truncate">Abrir {shared.name.trim() || 'el terrario compartido'}</span>
                <span className="block text-[15px] font-normal">Ha llegado con el enlace. Se guardará como proyecto nuevo.</span>
              </span>
            </button>
          )}
          {resumable && (
            <button data-rise type="button" autoFocus onClick={() => open(resumable.id)} className={`${option} bg-forest text-on-forest hover:opacity-90`}>
              <Icon name="play" />
              <span className="min-w-0">
                <span className="block truncate">Continuar con {resumable.name}</span>
                <span className="block text-[15px] font-normal">Día {resumable.day}</span>
              </span>
            </button>
          )}
          <button data-rise type="button" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}
            className={`${option} ${resumable || shared ? 'border border-line bg-panel hover:border-muted' : 'bg-forest text-on-forest hover:opacity-90'}`}>
            <Icon name="plus" /> Crear un nuevo ecosistema
          </button>
          {choosing && (
            <div className="grid gap-3">
              <ModePicker mode={mode} onPick={setMode} />
              <div>
                <div role="group" aria-label="Bioma" className="flex">
                  {BIOME_IDS.map((id) => (
                    <button key={id} type="button" aria-pressed={biome === id} onClick={() => setBiome(id)}
                      className={`h-9 grow rounded-md px-2 text-[15px] font-medium ${biome === id ? 'bg-ink text-paper' : 'text-muted hover:bg-line hover:text-ink'}`}>
                      {BIOMES[id].name}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-[14px] text-muted">{BIOMES[biome].description}</p>
              </div>
              <div role="group" aria-label="Elige un recipiente" className="grid grid-cols-4 gap-2">
                {KINDS.map((kind) => (
                  <button key={kind} type="button" title={CONTAINERS[kind].description} onClick={() => createEmpty(kind, mode, biome)}
                    className="grid justify-items-center gap-1.5 rounded-lg border border-line bg-panel px-1 pt-3 pb-2 text-[15px] hover:border-muted">
                    <ContainerShape kind={kind} className="h-14 w-full" />
                    {CONTAINERS[kind].name}
                  </button>
                ))}
              </div>
            </div>
          )}
          <button data-rise type="button" onClick={() => openDemo()} className={`${option} border border-line bg-panel hover:border-muted`}>
            <Icon name="eye" /> Explorar ecosistema de demostración
          </button>
          <div data-rise role="group" aria-label="Otras demostraciones" className="flex flex-wrap items-center gap-x-2 pl-5 text-muted">
            También
            {(['temperate', 'desert'] as const).map((id) => (
              <button key={id} type="button" onClick={() => openDemo(id)} className={minor}>{BIOMES[id].demo.name}</button>
            ))}
          </div>
          <div data-rise className="mt-1 flex flex-wrap gap-x-2">
            {(hasProjects || shared) && <button type="button" onClick={onOpenProjects} className={minor}>Todos los proyectos</button>}
            <ImportButton className={`${minor} flex items-center gap-2`}>Importar un archivo</ImportButton>
          </div>
        </div>
        {problem && <p role="alert" className="mt-4 text-clay">{problem}</p>}
      </div>
    </div>
  )
}
