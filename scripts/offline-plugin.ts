import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import type { Plugin } from 'vite'

/** Alfabetos que la interfaz, en español, no usa, y fuentes repetidas en un formato antiguo. */
const UNUSED = /-(cyrillic|greek|vietnamese)|\.woff$/

/**
 * Añade a la compilación `sw.js`, un service worker con la lista exacta de archivos de esta versión. Cada versión
 * guarda los suyos aparte y no borra los de la anterior hasta que nadie los usa.
 */
export function offline(): Plugin {
  return {
    name: 'diorama-offline',
    apply: 'build',
    async generateBundle(_, bundle) {
      const pub = (await readdir('public')).filter((f) => !f.startsWith('.'))
      const files = [...Object.keys(bundle).filter((f) => f !== 'index.html' && !UNUSED.test(f)), ...pub].sort()
      const hash = createHash('sha256')
      for (const f of Object.keys(bundle).sort()) {
        const item = bundle[f]!
        hash.update(f).update(item.type === 'chunk' ? item.code : item.source)
      }
      for (const f of pub) hash.update(f).update(await readFile(`public/${f}`))
      // La página se emite después que esto: cuenta su original.
      hash.update(await readFile('index.html'))
      const template = await readFile(new URL('./sw.template.js', import.meta.url), 'utf8')
      const source = template.replace("'__VERSION__'", JSON.stringify(hash.digest('hex').slice(0, 12))).replace("'__FILES__'", JSON.stringify(['./', ...files]))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}
