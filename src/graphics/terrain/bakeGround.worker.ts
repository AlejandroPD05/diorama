import { bakeGround } from './bakeGround'

const { albedo, surface } = bakeGround()
self.postMessage({ albedo, surface }, { transfer: [albedo.buffer, surface.buffer] })
