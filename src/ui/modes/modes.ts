import type { Mode } from '@/persistence/project'

export const MODES: Record<Mode, { name: string; description: string }> = {
  creative: { name: 'Creativo', description: 'Diseña sin prisa. El tiempo está detenido: nada se seca ni se marchita.' },
  ecosystem: { name: 'Ecosistema', description: 'El tiempo corre y cada decisión tiene consecuencias. El reto es mantener el equilibrio.' },
  experiment: { name: 'Experimentación', description: 'Fuerza las condiciones y mira cómo responde. Lo que cambies aquí es real; las proyecciones, no.' },
}
