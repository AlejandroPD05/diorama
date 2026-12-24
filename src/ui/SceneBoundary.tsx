import { Component, type ErrorInfo, type ReactNode } from 'react'

/** Si WebGL no está disponible o la escena falla, el resto de la aplicación sigue en pie. */
export class SceneBoundary extends Component<{ children: ReactNode; onError: () => void }, { message: string | null }> {
  override state = { message: null }

  static getDerivedStateFromError(error: unknown) {
    return { message: error instanceof Error ? error.message : String(error) }
  }

  override componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('Fallo en la escena 3D', error, info.componentStack)
    this.props.onError()
  }

  override render() {
    if (this.state.message === null) return this.props.children
    return (
      <div role="alert" className="absolute inset-0 grid place-content-center gap-2 px-6 text-center">
        <p className="font-serif text-2xl">No se puede mostrar el terrario en 3D</p>
        <p className="max-w-md text-muted">Comprueba que el navegador tiene activada la aceleración gráfica y recarga la página. Detalle: {this.state.message}</p>
      </div>
    )
  }
}
