import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { advanceEcosystem } from '@/ecology'
import { MemoryStorage } from './storage'

const storage = new MemoryStorage()
vi.stubGlobal('window', Object.assign(new EventTarget(), { localStorage: storage }))
vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible', querySelector: () => null }))
vi.stubGlobal('localStorage', storage)
vi.stubGlobal('location', { href: 'https://ejemplo.test/' })
Object.assign(window, { history: { replaceState: () => undefined } })

const { useProjects, showcase, startAutosave, projectStore, provideThumbnail } = await import('@/state/projects')
const { useStudio, getEco } = await import('@/state/studio')
const { useEditor } = await import('@/state/editor')
const { useGuide, guideStep } = await import('@/state/guide')

const projects = () => useProjects.getState()
const studio = () => useStudio.getState()
const stored = () => {
  const r = projectStore.read(projects().current!.id)
  if (!r?.ok) throw new Error('no guardado')
  return r.project
}

describe('proyectos', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    projects().goHome(true)
    storage.clear()
    storage.quota = Infinity
    showcase()
  })
  afterEach(() => vi.useRealTimers())

  it('no guarda nada hasta que se elige algo', () => {
    expect(storage.length).toBe(0)
    expect(projects()).toMatchObject({ screen: 'welcome', resumable: null, hasProjects: false })
  })

  it('la lista no espera a la miniatura, que se guarda en cuanto la hay', () => {
    projects().openDemo()
    const { id } = projects().current!
    const shot: { image?: string } = {}
    provideThumbnail(() => shot.image)
    projects().refreshEntries()
    expect(projects().entries.map((e) => e.id)).toEqual([id])
    // Aún no hay imagen del terrario tal como está: no se toca la anterior.
    expect(projects().refreshThumbnail()).toBe(false)
    expect(stored().thumbnail).toBeUndefined()
    shot.image = 'data:image/webp;base64,AA'
    expect(projects().refreshThumbnail()).toBe(true)
    expect(stored().thumbnail).toBe(shot.image)
    expect(projects().entries[0]!.project!.thumbnail).toBe(shot.image)
    provideThumbnail(null)
    projects().goHome(true)
    expect(projects().refreshThumbnail()).toBe(true)
  })

  it('crear da un recipiente vacío y en pausa, con nombre libre', () => {
    projects().createEmpty('box')
    expect(studio()).toMatchObject({ projectName: 'Mi terrario', paused: true })
    expect(studio().design).toMatchObject({ container: 'box', substrate: [], elements: [] })
    projects().goHome()
    projects().createEmpty('dome')
    expect(studio().projectName).toBe('Mi terrario 2')
  })

  it('cerrar y volver recupera diseño, ecosistema, nombre y reloj', () => {
    projects().openDemo()
    advanceEcosystem(getEco(), studio().design, 5 * 1440)
    studio().setSpeed(20)
    projects().rename(projects().current!.id, '  Selva  ')
    const eco = JSON.stringify(getEco())
    const { design } = studio()
    const { id } = projects().current!
    projects().goHome()
    expect(projects().resumable).toMatchObject({ id, name: 'Selva', day: 6 })
    projects().createEmpty('sphere')
    expect(projects().open(id)).toBe(true)
    expect(JSON.stringify(getEco())).toBe(eco)
    expect(studio().design).toEqual(design)
    expect(studio()).toMatchObject({ projectName: 'Selva', speed: 20, canUndo: false })
  })

  it('el autoguardado espera a que pare la edición y no escribe si nada cambia', () => {
    projects().openDemo()
    const stop = startAutosave()
    const write = vi.spyOn(storage, 'setItem')
    for (let i = 1; i <= 5; i++) {
      studio().setEnvironment({ photoperiod: i })
      vi.advanceTimersByTime(300)
    }
    expect(projects().status).toBe('dirty')
    expect(write).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1000)
    expect(projects().status).toBe('saved')
    expect(write).toHaveBeenCalledTimes(1)
    expect(stored().design.environment.photoperiod).toBe(5)
    vi.advanceTimersByTime(60_000)
    expect(write).toHaveBeenCalledTimes(1)
    advanceEcosystem(getEco(), studio().design, 100)
    vi.advanceTimersByTime(10_000)
    expect(write).toHaveBeenCalledTimes(2)
    write.mockRestore()
    stop()
  })

  it('cerrar la página guarda en el acto', () => {
    projects().openDemo()
    const stop = startAutosave()
    studio().setEnvironment({ ventilation: 0.5 })
    window.dispatchEvent(new Event('pagehide'))
    expect(stored().design.environment.ventilation).toBe(0.5)
    stop()
  })

  it('un conflicto detiene el autoguardado y ofrece una copia', () => {
    projects().openDemo()
    const stop = startAutosave()
    const original = projects().current!.id
    projectStore.save({ ...stored(), name: 'De la otra pestaña' })
    studio().setEnvironment({ ventilation: 0.7 })
    vi.advanceTimersByTime(1000)
    expect(projects()).toMatchObject({ status: 'failed', failure: 'conflict' })
    projects().goHome()
    expect(projects().screen).toBe('studio')
    projects().saveAsCopy()
    expect(projects()).toMatchObject({ status: 'saved', failure: null })
    expect(stored()).toMatchObject({ name: 'Bosque tropical (copia)', design: { environment: { ventilation: 0.7 } } })
    expect(projectStore.read(original)).toMatchObject({ project: { name: 'De la otra pestaña' } })
    stop()
  })

  it('sin espacio lo dice, y se recupera al liberar sitio', () => {
    projects().openDemo()
    const stop = startAutosave()
    storage.quota = 100
    studio().setPaused(true)
    vi.advanceTimersByTime(1000)
    expect(projects()).toMatchObject({ status: 'failed', failure: 'full' })
    storage.quota = Infinity
    vi.advanceTimersByTime(10_000)
    expect(projects()).toMatchObject({ status: 'saved', failure: null })
    stop()
  })

  it('duplicar crea otro independiente; eliminar el abierto vuelve al inicio sin resucitarlo', () => {
    projects().openDemo()
    const { id } = projects().current!
    projects().duplicate(id)
    expect(projects().entries.map((e) => e.project?.name).sort()).toEqual(['Bosque tropical', 'Bosque tropical (copia)'])
    projects().duplicate(projects().entries.find((e) => e.id !== id)!.id)
    expect(projects().entries.map((e) => e.project?.name)).toContain('Bosque tropical (copia) 2')
    projects().remove(id)
    expect(projects().screen).toBe('welcome')
    expect(projectStore.read(id)).toBeNull()
    expect(projects().resumable?.name).toMatch(/^Bosque tropical \(copia\)/)
  })

  it('reiniciar conserva lo construido y devuelve el ecosistema al día 1', () => {
    projects().openDemo()
    advanceEcosystem(getEco(), studio().design, 20 * 1440)
    useEditor.getState().select('demo-4')
    useEditor.getState().remove()
    projects().restart()
    expect(getEco().minutes).toBe(540)
    expect(getEco().events).toEqual([])
    expect(studio().design.elements.some((e) => e.id === 'demo-4')).toBe(false)
    expect(stored().eco.minutes).toBe(540)
  })

  it('reiniciar devuelve la fauna y los tamaños del primer día, también tras cerrar y volver', async () => {
    projects().openDemo()
    const born = structuredClone(getEco().cells)
    const link = await projects().shareLink(projects().current!.id)
    advanceEcosystem(getEco(), studio().design, 5 * 1440)
    projects().restart()
    expect(getEco().cells.springtails).toEqual(born.springtails)
    expect(getEco().cells.isopods).toEqual(born.isopods)

    if (!link) throw new Error('sin enlace')
    await projects().receive(new URL(link).hash)
    projects().openShared()
    const first = structuredClone(getEco())
    advanceEcosystem(getEco(), studio().design, 5 * 1440)
    const { id } = projects().current!
    projects().goHome(true)
    projects().open(id)
    projects().restart()
    expect(getEco().plants).toEqual(first.plants)
    expect(getEco().cells.springtails).toEqual(first.cells.springtails)
  })

  it('con un enlace por abrir, renombrar otro proyecto no cambia el terrario que se ofrece', async () => {
    projects().openDemo()
    const { id } = projects().current!
    const link = await projects().shareLink(id)
    projects().createEmpty('sphere')
    const own = projects().current!.id
    if (!link) throw new Error('sin enlace')
    await projects().receive(new URL(link).hash)
    const { container } = studio().design
    projects().rename(own, 'Otro')
    expect(projects().shared).not.toBeNull()
    expect(projects().resumable).toBeNull()
    expect(studio().design.container).toBe(container)
  })

  it('la guía avanza con lo que se hace de verdad y no vuelve tras terminar', () => {
    projects().createEmpty('dome')
    const step = () => guideStep(useGuide.getState())?.number ?? null
    expect(step()).toBe(1)
    useEditor.getState().setSubstrate([{ material: 'gravel', thickness: 0.2 }, { material: 'soil', thickness: 0.3 }])
    expect(step()).toBe(2)
    useEditor.getState().startPlacing('moss')
    useEditor.getState().commitDraft()
    expect(step()).toBe(3)
    studio().setPaused(false)
    expect(step()).toBeNull()
    projects().createEmpty('dome')
    expect(step()).toBeNull()
  })

  it('sin sustrato no se planta, y se explica', () => {
    projects().createEmpty('dome')
    useEditor.getState().startPlacing('fern')
    useEditor.getState().commitDraft()
    expect(studio().design.elements).toEqual([])
    expect(useEditor.getState().notice?.text).toContain('sustrato')
    useEditor.getState().startPlacing('boulder')
    useEditor.getState().commitDraft()
    expect(studio().design.elements).toHaveLength(1)
  })

  it('eliminar o renombrar desde el inicio actualiza lo que se ofrece continuar', () => {
    projects().openDemo()
    const { id } = projects().current!
    projects().goHome()
    projects().rename(id, 'Selva')
    expect(projects().resumable?.name).toBe('Selva')
    projects().remove(id)
    expect(projects()).toMatchObject({ resumable: null, hasProjects: false, entries: [] })
  })

  it('renombrar un proyecto con el ecosistema dañado no toca nada más, y duplicarlo avisa', () => {
    projects().openDemo()
    advanceEcosystem(getEco(), studio().design, 1440)
    const { id } = projects().current!
    projects().goHome()
    const key = `diorama.project.${id}`
    const raw = JSON.parse(storage.getItem(key)!) as { name: string; revision: number; eco: { minutes: number; cells: { soilWater: (number | null)[] } } }
    raw.eco.cells.soilWater[100] = null
    storage.setItem(key, JSON.stringify(raw))
    projects().rename(id, 'Selva')
    expect(JSON.parse(storage.getItem(key)!)).toEqual({ ...raw, name: 'Selva', revision: raw.revision + 1 })
    projects().duplicate(id)
    expect(projects().problem).toContain('dañado')
  })

  const asFile = (content: string) => new Blob([content])

  it('exportar e importar da un proyecto nuevo e idéntico, sin tocar el original', async () => {
    projects().openDemo()
    advanceEcosystem(getEco(), studio().design, 5 * 1440)
    const { id } = projects().current!
    const file = projects().exportFile(id)!
    expect(file.name).toBe('Bosque tropical')
    const eco = JSON.stringify(getEco())
    const { design } = studio()
    expect(await projects().importFile(asFile(file.content))).toBe(true)
    expect(projects().current!.id).not.toBe(id)
    expect(studio().projectName).toBe('Bosque tropical 2')
    expect(JSON.stringify(getEco())).toBe(eco)
    expect(studio().design).toEqual(design)
    expect(stored().name).toBe('Bosque tropical 2')
    expect(projectStore.list()).toHaveLength(2)
    expect(projects().open(id)).toBe(true)
    expect(studio().projectName).toBe('Bosque tropical')
  })

  it('un archivo ajeno, dañado, enorme o más reciente se explica y no cambia nada', async () => {
    projects().openDemo()
    const { id } = projects().current!
    const newer = JSON.stringify({ ...(JSON.parse(projects().exportFile(id)!.content) as object), version: 999 })
    for (const [content, text] of [['hola', /no es un proyecto/], ['{"a":1}', /no es un proyecto/], [newer, /más reciente/]] as const) {
      expect(await projects().importFile(asFile(content))).toBe(false)
      expect(projects().problem).toMatch(text)
    }
    expect(await projects().importFile({ size: 1e9, text: () => Promise.reject(new Error('no debe leerse')) })).toBe(false)
    expect(projects().problem).toMatch(/demasiado grande/)
    expect(projects().current!.id).toBe(id)
    expect(projectStore.list()).toHaveLength(1)
  })

  it('sin espacio, importar avisa y sigue abierto lo que había', async () => {
    projects().openDemo()
    const { id } = projects().current!
    const { content } = projects().exportFile(id)!
    projects().save()
    storage.quota = 10
    expect(await projects().importFile(asFile(content))).toBe(false)
    expect(projects().problem).toMatch(/espacio/)
    expect(projects().current!.id).toBe(id)
  })
})
