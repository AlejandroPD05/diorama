export interface BrowserHelp {
  name: string
  /** Página de ajustes que se escribe en la barra de direcciones: una web no puede abrirla. */
  address: string | null
  option: string
}

const CHROMIUM_OPTION = '«Usar aceleración por hardware (o de gráficos) cuando esté disponible»'

/** Dónde se activa la aceleración en cada navegador. */
export function browserHelp(agent: string, brave = false): BrowserHelp {
  if (brave) return { name: 'Brave', address: 'brave://settings/system', option: CHROMIUM_OPTION }
  if (/Edg\//.test(agent)) return { name: 'Edge', address: 'edge://settings/system', option: CHROMIUM_OPTION }
  if (/OPR\//.test(agent)) return { name: 'Opera', address: 'opera://settings/system', option: CHROMIUM_OPTION }
  if (/Firefox\//.test(agent)) return { name: 'Firefox', address: 'about:preferences#general', option: '«Usar aceleración de hardware cuando esté disponible», dentro de Rendimiento' }
  if (/Chrome\//.test(agent)) return { name: 'Chrome', address: 'chrome://settings/system', option: CHROMIUM_OPTION }
  return { name: 'tu navegador', address: null, option: 'la aceleración por hardware' }
}
