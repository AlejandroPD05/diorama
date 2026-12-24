/**
 * GLSL compartido por follaje, tallos, musgo, hongos y hojarasca.
 *
 * Toda la geometría instanciada crece a lo largo de +Z (0 = inserción, 1 = ápice) con el haz hacia +Y.
 * El arco, el enrollado y el plegado se resuelven en el vértice con la misma función que usa la CPU
 * (ver bend.ts), de modo que tallos y hojas encajan sin costuras.
 */
export const BEND_STEPS = 10

export const FLORA_VERTEX_PARS = /* glsl */ `
attribute vec4 aBend;
attribute vec4 aTone;
attribute vec2 aSway;
uniform float uTime;
uniform float uSway;
varying vec4 vTone;
varying vec3 vFlora;
varying float vPhase;
varying vec3 vFloraWorld;

float floraTheta(float s) {
  return (aBend.x + sin(uTime * 1.3 + aBend.w * 6.2831) * 0.035 * uSway * aSway.y) * s
  #ifdef FLORA_LEAF
    + aBend.y * s * s * s
  #endif
  ;
}

void floraDeform(inout vec3 p, inout vec3 n) {
  #if defined(FLORA_STEM)
    p.xy *= aBend.z * mix(1.0, aBend.y, p.z);
  #elif defined(FLORA_FUNGUS)
    float cap = step(uv.x, 3.5);
    float open = aBend.z;
    p.xy *= aBend.y * mix(1.0, mix(0.62, 1.18, open), cap);
    p.z = mix(p.z, 1.0 + (p.z - 1.0) * mix(1.5, 0.55, open), cap);
    n = normalize(vec3(n.xy, n.z * mix(1.0, mix(0.6, 1.9, open), cap)));
  #else
    float side = p.x < 0.0 ? -1.0 : 1.0;
    float fc = cos(aBend.z);
    float fs = sin(aBend.z);
    float ax = abs(p.x);
    float nx = n.x * side;
    p = vec3(side * (ax * fc + p.y * fs), p.y * fc - ax * fs, p.z);
    n = vec3(side * (nx * fc + n.y * fs), n.y * fc - nx * fs, n.z);
  #endif
  float s = clamp(p.z, 0.0, 1.0);
  float extra = p.z - s;
  float ds = s / ${BEND_STEPS}.0;
  vec2 q = vec2(0.0);
  for (int i = 0; i < ${BEND_STEPS}; i++) {
    float th = floraTheta(ds * (float(i) + 0.5));
    q += ds * vec2(cos(th), -sin(th));
  }
  float t = floraTheta(s);
  float c = cos(t);
  float k = sin(t);
  p = vec3(p.x, q.y + p.y * c - extra * k, q.x + p.y * k + extra * c);
  n = vec3(n.x, n.y * c - n.z * k, n.y * k + n.z * c);
}

/* Campo de desplazamiento continuo en el mundo: lo que está unido se mueve junto. */
vec3 floraBreeze(vec3 w) {
  float h = max(0.0, w.y - aSway.x);
  float a = uSway * aSway.y * h * (0.35 + h) * 0.012;
  return a * vec3(
    sin(uTime * 0.83 + w.x * 1.3 + w.z * 0.9) + 0.45 * sin(uTime * 1.9 + w.z * 2.6),
    0.0,
    sin(uTime * 0.71 + w.z * 1.1 - w.x * 0.8) + 0.4 * sin(uTime * 2.2 + w.x * 2.1)
  );
}
`

export const FLORA_BEGIN_NORMAL = /* glsl */ `
vec3 floraP = position;
vec3 objectNormal = normal;
floraDeform(floraP, objectNormal);
#ifdef USE_TANGENT
  vec3 objectTangent = tangent.xyz;
#endif
vTone = aTone;
vFlora = vec3(uv, position.z);
vPhase = aBend.w;
`

export const FLORA_BEGIN_VERTEX = /* glsl */ `
vec3 transformed = floraP;
`

/** En el pase de sombras no existe el bloque de normales; se deforma aquí. */
export const FLORA_BEGIN_VERTEX_DEPTH = /* glsl */ `
vec3 transformed = position;
vec3 floraN = normal;
floraDeform(transformed, floraN);
`

export const FLORA_PROJECT = /* glsl */ `
vec4 floraWorld = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
floraWorld.xyz += floraBreeze(floraWorld.xyz);
vFloraWorld = floraWorld.xyz;
vec4 mvPosition = viewMatrix * floraWorld;
gl_Position = projectionMatrix * mvPosition;
`

export const FLORA_WORLDPOS = /* glsl */ `
vec4 worldPosition = floraWorld;
`

export const FLORA_FRAGMENT_PARS = /* glsl */ `
varying vec4 vTone;
varying vec3 vFlora;
varying float vPhase;
varying vec3 vFloraWorld;
uniform vec3 uGhost;
uniform float uGhostAmount;
`

/**
 * Sustituye la ecuación directa: añade luz transmitida por el limbo cuando el sol está al otro lado
 * y un envolvente suave que evita el terminador duro propio del plástico.
 */
export const TRANSLUCENT_LIGHTING = /* glsl */ `
uniform vec3 uTransmit;
uniform float uWrap;
float floraThin = 1.0;
void RE_Direct_Flora(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  float nl = dot(geometryNormal, directLight.direction);
  float back = saturate(-nl);
  float halo = pow(saturate(dot(-directLight.direction, geometryViewDir)), 6.0);
  float wrap = saturate((nl + uWrap) / (1.0 + uWrap)) - saturate(nl);
  reflectedLight.directDiffuse += directLight.color * RECIPROCAL_PI * material.diffuseContribution
    * (uTransmit * floraThin * back * (0.75 + 1.4 * halo) + max(0.0, wrap) * 0.55);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Flora
`

/** Ruido 3D precalculado: xyz = gradiente, w = valor, ambos en [-1, 1]. Periodo 1. */
export const NOISE3_PARS = /* glsl */ `
precision highp sampler3D;
uniform sampler3D uNoise;
vec4 noise3(vec3 p) { return texture(uNoise, p) * 2.0 - 1.0; }
vec4 fbm3(vec3 p) {
  vec4 a = noise3(p);
  vec4 b = noise3(p * 2.17 + 0.31);
  vec4 c = noise3(p * 4.63 + 0.67);
  return a * 0.55 + b * 0.29 + c * 0.16;
}
`
