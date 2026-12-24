/** Ruido de valor 3D en CPU con hash entero en línea: se evalúa cientos de miles de veces por roca. */
function lattice(x: number, y: number, z: number, seed: number): number {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(z, 0x9e3779b1) ^ seed
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1
}

export function noise3(x: number, y: number, z: number, seed: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z)
  const fx = x - xi, fy = y - yi, fz = z - zi
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz)
  const row = (j: number, k: number) => {
    const a = lattice(xi, yi + j, zi + k, seed)
    return a + (lattice(xi + 1, yi + j, zi + k, seed) - a) * u
  }
  const p0 = row(0, 0), p1 = row(1, 0), q0 = row(0, 1), q1 = row(1, 1)
  const p = p0 + (p1 - p0) * v
  return p + (q0 + (q1 - q0) * v - p) * w
}

export function fbm3(x: number, y: number, z: number, seed: number, octaves: number): number {
  let sum = 0, amp = 0.5, norm = 0, f = 1
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise3(x * f, y * f, z * f, seed + o * 131)
    norm += amp
    amp *= 0.5
    f *= 2.07
  }
  return sum / norm
}

/** Crestas: 1 en el eje de la grieta, 0 lejos. */
export const ridge = (n: number, sharp: number) => Math.pow(1 - Math.min(1, Math.abs(n)), sharp)
