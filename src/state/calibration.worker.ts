import type { Reading } from '@/domain/calibration'
import type { DioramaDesign } from '@/domain/types'
import type { EcoState } from '@/ecology'
import { calibrate, type CalibrationResult } from '@/ecology/calibration'

export interface CalibrationJob { state: EcoState; design: DioramaDesign; readings: Reading[] }
export type CalibrationMessage = { progress: number } | { result: CalibrationResult }

self.onmessage = ({ data }: MessageEvent<CalibrationJob>) => {
  const send = (m: CalibrationMessage) => self.postMessage(m)
  send({ result: calibrate(data.state, data.design, data.readings, (progress) => send({ progress })) })
}
