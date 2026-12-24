import type { DioramaDesign } from '@/domain/types'
import type { EcoState } from '@/ecology'
import { type Plan, project } from '@/ecology/projection'

export interface ProjectionJob { state: EcoState; design: DioramaDesign; plan: Plan; days: number }

self.onmessage = ({ data }: MessageEvent<ProjectionJob>) => {
  self.postMessage(project(data.state, data.design, data.plan, data.days))
}
