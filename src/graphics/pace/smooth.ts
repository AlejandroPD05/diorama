/**
 * Lima los bordes dentados: donde hay contraste, promedia a lo largo del borde (FXAA en su forma breve). El que trae
 * Three hace el triple de lecturas, que aquí paga el procesador, y su compilación da avisos en Windows.
 */
export const SMOOTH_GLSL = /* glsl */ `
uniform sampler2D tDiffuse; uniform vec2 resolution;
varying vec2 vUv;
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
void main() {
  vec4 centre = texture2D(tDiffuse, vUv);
  float nw = luma(texture2D(tDiffuse, vUv + vec2(-1.0, 1.0) * resolution).rgb);
  float ne = luma(texture2D(tDiffuse, vUv + vec2(1.0, 1.0) * resolution).rgb);
  float sw = luma(texture2D(tDiffuse, vUv + vec2(-1.0, -1.0) * resolution).rgb);
  float se = luma(texture2D(tDiffuse, vUv + vec2(1.0, -1.0) * resolution).rgb);
  float m = luma(centre.rgb);
  float low = min(m, min(min(nw, ne), min(sw, se)));
  float high = max(m, max(max(nw, ne), max(sw, se)));
  gl_FragColor = centre;
  if (high - low > max(0.04, high * 0.125)) {
    // Perpendicular a la dirección en que cambia la luz.
    vec2 along = vec2((nw + ne) - (sw + se), (nw + sw) - (ne + se));
    float reduce = max((nw + ne + sw + se) * 0.03125, 0.0078125);
    along = clamp(along / (min(abs(along.x), abs(along.y)) + reduce), -4.0, 4.0) * resolution;
    vec4 near = 0.5 * (texture2D(tDiffuse, vUv - along / 6.0) + texture2D(tDiffuse, vUv + along / 6.0));
    vec4 far = 0.5 * near + 0.25 * (texture2D(tDiffuse, vUv - along * 0.5) + texture2D(tDiffuse, vUv + along * 0.5));
    float l = luma(far.rgb);
    gl_FragColor = l < low || l > high ? near : far;
  }
}`
