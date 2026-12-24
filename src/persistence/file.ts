/** Un proyecto con un año de historia ocupa menos de 1 MB: por encima de esto no es un proyecto. */
export const MAX_FILE_BYTES = 20 * 1024 * 1024
export const FILE_EXTENSION = '.diorama.json'

/** Nombre de archivo válido en Windows, macOS y Linux. */
export function fileName(name: string, extension: string = FILE_EXTENSION): string {
  // eslint-disable-next-line no-control-regex -- los caracteres de control son justo lo que se quita
  const safe = name.replace(/[<>:"/\\|?*\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '')
  return `${/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(safe) ? `${safe}_` : safe || 'terrario'}${extension}`
}
