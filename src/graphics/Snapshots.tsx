import { useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import { PerspectiveCamera, Vector3 } from 'three'
import { provideThumbnail } from '@/state/projects'
import { useStudio } from '@/state/studio'
import { FOV, frame } from './framing'
import { pace } from './pace/signal'

const WIDTH = 240
const HEIGHT = 180

const view = new PerspectiveCamera(FOV, WIDTH / HEIGHT, 0.1, 80)
const direction = new Vector3()

/** Miniatura del proyecto: el recipiente entero y sin guías, desde donde se está mirando. No depende de la forma de la ventana. */
export function Snapshots() {
  const get = useThree((s) => s.get)
  useEffect(() => {
    provideThumbnail(() => {
      const { gl, scene, camera } = get()
      const overlay = scene.getObjectByName('editor-overlay')
      if (overlay) overlay.visible = false
      const { target, distance } = frame(useStudio.getState().design.container, { aspect: WIDTH / HEIGHT, margin: 1.04, lift: 0 })
      view.position.copy(camera.getWorldDirection(direction)).multiplyScalar(-distance).add(target)
      view.lookAt(target)
      const portrait = pace.portrait?.(view, target)
      const { size } = get()
      // Sin tarjeta gráfica, dibujar en una esquina cuesta la décima parte que llenar el lienzo.
      const scale = portrait ? Math.min(2, size.width / WIDTH, size.height / HEIGHT) : 0
      const corner = portrait === 'cropped' ? { width: WIDTH * scale, height: HEIGHT * scale } : null
      if (corner) gl.setViewport(0, 0, corner.width, corner.height)
      if (!portrait || corner) gl.render(scene, view)
      if (corner) gl.setViewport(0, 0, size.width, size.height)
      if (overlay) overlay.visible = true
      pace.repaint = true
      if (portrait === 'later') return undefined
      const canvas = Object.assign(document.createElement('canvas'), { width: WIDTH, height: HEIGHT })
      const context = canvas.getContext('2d')
      if (!context) return undefined
      // Se copia en la misma tarea que dibuja: después el navegador vacía el búfer. Al encoger el lienzo a 4:3 se deshace su deformación.
      const { domElement } = gl
      const [w, h] = corner ? [corner.width * gl.getPixelRatio(), corner.height * gl.getPixelRatio()] : [domElement.width, domElement.height]
      context.drawImage(domElement, 0, domElement.height - h, w, h, 0, 0, WIDTH, HEIGHT)
      return canvas.toDataURL('image/webp', 0.8)
    })
    return () => provideThumbnail(null)
  }, [get])
  return null
}
