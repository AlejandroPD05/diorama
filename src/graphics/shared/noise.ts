/** Ruido GLSL compartido (sin texturas). Prefijo `dn` para no chocar con otros shaders. */
export const NOISE_GLSL = /* glsl */ `
float dnHash21(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float dnHash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
vec3 dnHash33(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}
float dnNoise2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(dnHash21(i), dnHash21(i + vec2(1, 0)), f.x),
             mix(dnHash21(i + vec2(0, 1)), dnHash21(i + vec2(1, 1)), f.x), f.y);
}
float dnNoise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(dnHash31(i), dnHash31(i + vec3(1, 0, 0)), f.x), mix(dnHash31(i + vec3(0, 1, 0)), dnHash31(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(dnHash31(i + vec3(0, 0, 1)), dnHash31(i + vec3(1, 0, 1)), f.x), mix(dnHash31(i + vec3(0, 1, 1)), dnHash31(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
float dnFbm2(vec2 p) {
  return dnNoise2(p) * 0.53 + dnNoise2(p * 2.03 + 17.1) * 0.28 + dnNoise2(p * 4.11 - 5.7) * 0.19;
}
float dnFbm3(vec3 p) {
  return dnNoise3(p) * 0.55 + dnNoise3(p * 2.07 + 9.2) * 0.29 + dnNoise3(p * 4.19 - 3.4) * 0.16;
}
`
