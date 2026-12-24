/**
 * Salida premultiplicada para vidrio, vaho y agua: color = luz sumada, alpha = cobertura.
 *
 * Con posprocesado se mezcla en un búfer lineal y no hay nada que corregir. Dibujando directamente al
 * canvas la mezcla ocurre en valores ya codificados en sRGB, donde sumar un reflejo tenue aclararía
 * muchísimo los oscuros; se compensa resolviendo la mezcla exacta para un fondo de tono medio
 * bajo la luz actual (necesita uAmbient, de STUDIO_GLSL).
 */
export const GLASS_OUTPUT_GLSL = /* glsl */ `
vec3 diToneMap(vec3 c) {
  #if defined( TONE_MAPPING )
    return toneMapping(c);
  #else
    return c;
  #endif
}
vec4 glassOutput(vec3 color, float alpha) {
  float code = linearToOutputTexel(vec4(0.5)).r;
  if (code < 0.6) return vec4(diToneMap(color), alpha);
  vec3 reference = uAmbient * 0.26;
  vec3 mixed = linearToOutputTexel(vec4(diToneMap(reference * (1.0 - alpha) + color), 1.0)).rgb;
  vec3 behind = linearToOutputTexel(vec4(diToneMap(reference), 1.0)).rgb;
  return vec4(max(mixed - behind * (1.0 - alpha), 0.0), alpha);
}
`
