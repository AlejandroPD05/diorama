import { BackSide, CustomBlending, FrontSide, type IUniform, MeshStandardMaterial, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, type Side } from 'three'
import { GLASS_OUTPUT_GLSL } from '../shared/blend'
import { NOISE_GLSL } from '../shared/noise'
import { STUDIO_GLSL, studio } from '../shared/studio'

const VERTEX = /* glsl */ `
attribute vec2 aShell;
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec2 vShell;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vShell = aShell;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`

const HEADER = /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec2 vShell;
${STUDIO_GLSL}
${NOISE_GLSL}
${GLASS_OUTPUT_GLSL}
/** El estudio mide unos 2 m: corregir el paralaje hace que el reflejo recorra el vidrio al orbitar. */
vec3 roomDirection(vec3 origin, vec3 dir) { return normalize(dir * 17.0 + origin - vec3(0.0, 1.2, 0.0)); }
`


/** Pared de vidrio: reflejo de Fresnel sumado y absorción verdosa que crece con el recorrido por el canto. */
const SHELL_FRAGMENT = /* glsl */ `
uniform float uFace;
${HEADER}
void main() {
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 N = normalize(vNormalW) * uFace;
  // Vidrio soplado: ondulación muy leve, distinta en cada cara, que deforma los reflejos.
  vec3 q = vWorld * 1.15 + vShell.y * 13.0;
  vec3 wave = vec3(dnNoise3(q), dnNoise3(q + 31.7), dnNoise3(q + 57.3)) - 0.5;
  float ndv = clamp(dot(N, V), 0.0, 1.0);
  vec3 Nw = normalize(N + wave * 0.055);
  float ndvw = clamp(dot(Nw, V), 0.0, 1.0);
  float fresnel = 0.04 + 0.96 * pow(1.0 - ndvw, 5.0);
  vec3 R = reflect(-V, Nw);
  float inner = vShell.y;
  vec3 refl = studioRadiance(roomDirection(vWorld, R), 0.05 + 0.035 * inner);
  float glint = pow(max(dot(R, uSunDir), 0.0), 900.0);
  refl += uSunColor * glint * 3.0;
  // La cara del fondo queda parcialmente tapada por el propio contenido y refleja menos.
  float gain = mix(0.8, 0.42, inner) * mix(0.38, 1.0, step(0.0, uFace));
  // Recorrido dentro de la pared: casi constante de frente y muy largo en la silueta.
  float rimward = pow(1.0 - ndv, 2.5);
  float path = 0.012 + 0.07 * rimward + 0.6 * pow(1.0 - ndv, 7.0);
  vec3 absorb = 1.0 - exp(-vec3(1.55, 0.85, 1.2) * path);
  float a = dot(absorb, vec3(0.3333));
  // De frente el vidrio absorbe pero no difunde: solo el canto tiene color propio.
  vec3 body = uAmbient * vec3(0.27, 0.35, 0.305) * a * (0.15 + 0.85 * rimward);
  float cover = min(fresnel * gain, 0.82);
  // Comprime los reflejos más intensos: a contraluz una luna plana llegaría a quemarse en blanco.
  vec3 shine = refl * cover;
  shine /= 1.0 + 0.55 * dot(shine, vec3(0.333)) / max(uAmbient.g, 0.02);
  gl_FragColor = glassOutput(shine + body * (1.0 - cover), 1.0 - (1.0 - a) * (1.0 - cover * 0.8));
}
`

/** Vidrio macizo (labios, pomos, cantos): actúa como lente y muestra el estudio invertido. */
const SOLID_FRAGMENT = /* glsl */ `
${HEADER}
void main() {
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 N = normalize(vNormalW);
  if (!gl_FrontFacing) N = -N;
  float ndv = clamp(dot(N, V), 0.0, 1.0);
  float fresnel = 0.045 + 0.955 * pow(1.0 - ndv, 5.0);
  vec3 refl = studioRadiance(roomDirection(vWorld, reflect(-V, N)), 0.07);
  refl += uSunColor * pow(max(dot(reflect(-V, N), uSunDir), 0.0), 500.0) * 3.0;
  vec3 inside = refract(-V, N, 0.66);
  vec3 exitN = normalize(N - 2.0 * dot(N, inside) * inside);
  vec3 through = refract(inside, -exitN, 1.5);
  if (dot(through, through) < 0.01) through = reflect(inside, -exitN);
  vec3 lens = studioRadiance(through, 0.16);
  // El canto acumula el verde del hierro del vidrio.
  float path = 0.35 + 0.65 * pow(1.0 - ndv, 1.5);
  vec3 tint = exp(-vec3(1.15, 0.42, 0.75) * path);
  vec3 body = lens * tint * 0.85 + uAmbient * vec3(0.05, 0.085, 0.066) * path;
  float cover = min(fresnel, 0.9);
  float alpha = mix(0.42, 0.86, pow(1.0 - ndv, 1.4));
  gl_FragColor = glassOutput(refl * cover + body * alpha * (1.0 - cover), 1.0 - (1.0 - alpha) * (1.0 - cover));
}
`

/**
 * Vaho de la cara interior. Las gotas son esferas repartidas en una rejilla 3D que la pared corta: así
 * no hay costuras ni estiramiento en ningún recipiente. \`uMist\` = condensación 0–1.
 */
const MIST_FRAGMENT = /* glsl */ `
uniform float uFace;
uniform float uMist;
uniform float uTop;
uniform float uGirth;
${HEADER}

const mat3 BEAD_TURN = mat3(0.612, 0.683, -0.399, -0.354, 0.690, 0.631, 0.707, -0.245, 0.664);

/** xyz = posición relativa a la gota (unidades de radio), w = cobertura. */
vec4 beads(vec3 p, float cell, float density, float seed) {
  // Rejilla girada respecto a la pared: si no, las gotas forman columnas.
  vec3 q = BEAD_TURN * p / cell + seed;
  vec3 id = floor(q);
  vec3 h = dnHash33(id);
  float r = mix(0.17, 0.48, h.x * h.x);
  vec3 c = r + (1.0 - 2.0 * r) * dnHash33(id + 19.7);
  vec3 d = (q - id - c) / r;
  float px = length(fwidth(q)) / r;
  float m = step(h.z, density) * (1.0 - smoothstep(1.0 - min(px, 0.7), 1.0, length(d)));
  // Por debajo de un par de píxeles la gota se disuelve en la niebla para no centellear.
  return vec4(d, m * (1.0 - smoothstep(0.5, 1.3, px)));
}

void main() {
  if (uMist < 0.002) discard;
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 Nout = normalize(vNormalW);
  vec3 N = Nout * uFace;
  float ndv = clamp(dot(N, V), 0.0, 1.0);
  float hgt = clamp(vWorld.y / uTop, 0.0, 1.0);
  // Condensa antes arriba y en el lado opuesto a la ventana, que es el más frío.
  float cool = 0.5 + 0.5 * dot(normalize(Nout.xz + 1e-4), vec2(0.819, -0.574));
  float patches = dnFbm3(vWorld * 1.7 + 4.0);
  float bias = 0.16 + 0.62 * smoothstep(0.18, 0.95, hgt) + 0.26 * cool + 0.5 * (patches - 0.5);
  float amount = smoothstep(0.0, 0.85, uMist * 1.25 - (1.0 - bias) * 0.62) * smoothstep(0.0, 0.06, uMist);

  float fog = amount * (0.45 + 0.55 * dnFbm3(vWorld * vec3(9.0, 5.0, 9.0)));

  // Regueros: bajan despacio, limpian el vaho a su paso y dejan una lágrima en la punta.
  float lane = vShell.x * uGirth / 0.17;
  float laneId = floor(lane);
  float seed = dnHash21(vec2(laneId, 3.1));
  float side = 1.0 - smoothstep(0.55, 0.85, abs(Nout.y));
  float running = step(0.86 - 0.36 * uMist, seed) * smoothstep(0.32, 0.6, uMist) * side;
  float cycle = uTime * mix(0.012, 0.03, fract(seed * 7.7)) + seed * 13.0;
  float start = uTop * mix(0.62, 0.98, dnHash21(vec2(laneId, floor(cycle))));
  float reach = fract(cycle);
  float head = start - reach * reach * start * 0.86;
  float path = (dnNoise2(vec2(laneId * 9.1, vWorld.y * 5.0)) - 0.5) * 0.5;
  float across = (fract(lane) - 0.5 - path * 0.7) * 0.17;
  float trailWidth = mix(0.008, 0.013, fract(seed * 5.3));
  float above = vWorld.y - head;
  float fadeOut = 1.0 - smoothstep(0.82, 1.0, reach);
  float trail = running * fadeOut * (1.0 - smoothstep(trailWidth * 0.55, trailWidth, abs(across))) * smoothstep(0.0, 0.02, above) * (1.0 - smoothstep(0.75, 1.0, (vWorld.y - head) / max(start - head, 0.05)));
  vec2 tear = vec2(across / 0.0165, above / (above > 0.0 ? 0.04 : 0.021));
  float tearMask = running * fadeOut * (1.0 - smoothstep(0.75, 1.0, length(tear)));
  fog *= 1.0 - 0.85 * max(trail, tearMask);

  // Tres tallas de gota; las grandes solo aparecen con mucho vaho.
  vec4 big = beads(vWorld, 0.085, amount * 0.34 * smoothstep(0.4, 0.9, uMist), 3.0);
  vec4 mid = beads(vWorld, 0.042, amount * 0.95 * smoothstep(0.18, 0.5, uMist), 11.0);
  vec4 fine = beads(vWorld, 0.021, amount * 0.95 * smoothstep(0.1, 0.35, uMist), 23.0);
  // Las gotas gordas han barrido el vaho a su alrededor.
  fog *= 1.0 - 0.7 * max(big.w, mid.w);
  vec4 drop = big;
  if (mid.w > drop.w) drop = mid;
  if (fine.w > drop.w) drop = fine;
  drop.w *= 1.0 - trail;
  if (tearMask > drop.w) drop = vec4(normalize(cross(vec3(0, 1, 0), Nout)) * tear.x + vec3(0, 1, 0) * tear.y, tearMask);

  vec3 lateral = drop.xyz - N * dot(drop.xyz, N);
  float l2 = min(dot(lateral, lateral), 0.98);
  vec3 bead = normalize(N * sqrt(1.0 - l2) + lateral);
  vec3 lens = studioRadiance(refract(-V, bead, 0.75), 0.25);
  vec3 spark = studioRadiance(reflect(-V, bead), 0.1);
  float beadF = 0.03 + 0.97 * pow(1.0 - clamp(dot(bead, V), 0.0, 1.0), 5.0);
  // Centro casi transparente; el contorno se oscurece y el brillo lo pone el reflejo.
  vec3 beadColor = mix(uAmbient * 0.34, lens, 0.5) * (1.0 - 0.6 * smoothstep(0.25, 0.95, l2)) + spark * (beadF + 0.09);

  vec3 fogColor = uAmbient * vec3(0.84, 0.875, 0.86) + uWindow * 0.02;
  float grazing = pow(1.0 - ndv, 2.0);
  float limit = mix(0.46, 0.37, step(0.0, uFace)) * mix(0.62, 1.12, smoothstep(0.25, 0.8, hgt));
  float fogA = min(fog * (limit + 0.22 * grazing), 0.56);
  float dropA = drop.w * mix(0.2, 0.62, l2 * l2);
  float trailA = trail * 0.16;
  float a = 1.0 - (1.0 - fogA) * (1.0 - dropA) * (1.0 - trailA);
  vec3 c = fogColor * fogA * (1.0 - dropA) + beadColor * dropA + uAmbient * trailA * 0.8;
  gl_FragColor = glassOutput(c, a);
}
`

const premultiplied = {
  transparent: true,
  depthWrite: false,
  blending: CustomBlending,
  blendSrc: OneFactor,
  blendDst: OneMinusSrcAlphaFactor,
  // El color ya sale premultiplicado: el reflejo es luz sumada, no cobertura.
  premultipliedAlpha: true,
} as const

const shader = (fragmentShader: string, side: Side, extra: Record<string, IUniform>) => new ShaderMaterial({
  ...premultiplied,
  side,
  uniforms: { ...studio, uFace: { value: side === BackSide ? -1 : 1 }, ...extra },
  vertexShader: VERTEX,
  fragmentShader,
})

export const createShellMaterial = (side: Side) => shader(SHELL_FRAGMENT, side, {})
export const createSolidMaterial = () => shader(SOLID_FRAGMENT, FrontSide, {})
export const createMistMaterial = (side: Side, mist: IUniform<number>, top: number, girth: number) =>
  shader(MIST_FRAGMENT, side, { uMist: mist, uTop: { value: top }, uGirth: { value: girth } })

/** Inserta color, rugosidad y relieve procedurales en espacio de objeto. */
function carved(base: MeshStandardMaterial, key: string, body: string): MeshStandardMaterial {
  base.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObject;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObject = position;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vObject;\nfloat carvedRough;\nfloat carvedHeight;\n${NOISE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n{\n${body}\n}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = carvedRough;')
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        {
          vec3 px = dFdx(-vViewPosition);
          vec3 py = dFdy(-vViewPosition);
          float hx = dFdx(carvedHeight);
          float hy = dFdy(carvedHeight);
          vec3 r1 = cross(py, normal);
          vec3 r2 = cross(normal, px);
          float det = dot(px, r1);
          vec3 grad = sign(det) * (hx * r1 + hy * r2);
          normal = normalize(abs(det) * normal - grad);
        }`)
  }
  base.customProgramCacheKey = () => `diorama-${key}`
  return base
}

/** Nogal torneado: anillos de un tablón cortado a lo largo de x, con lustre de cera. */
export const createWoodMaterial = () => carved(new MeshStandardMaterial({ roughness: 0.45, metalness: 0 }), 'walnut', /* glsl */ `
  vec3 p = vObject;
  float warp = dnFbm3(vec3(p.x * 0.55, p.y * 2.0, p.z * 1.6));
  float radius = length(vec2(p.y * 1.4 + 1.9, p.z * 0.9 + 0.35)) + warp * 0.42;
  float ringId = radius * 15.0;
  float ring = smoothstep(0.0, 0.75, fract(ringId)) * (1.0 - smoothstep(0.86, 1.0, fract(ringId)));
  float fibre = dnNoise3(vec3(p.x * 3.0, p.y * 90.0, p.z * 90.0));
  float pores = smoothstep(0.7, 0.86, dnNoise3(vec3(p.x * 5.0, p.y * 85.0, p.z * 85.0) + 5.0));
  vec3 c = mix(vec3(0.058, 0.032, 0.019), vec3(0.026, 0.0145, 0.0095), ring * 0.5);
  c *= 0.75 + 0.5 * dnNoise3(p * vec3(0.8, 3.0, 2.0) + 3.0);
  c *= 0.86 + 0.28 * fibre;
  c *= 1.0 - 0.3 * pores;
  diffuseColor.rgb = c;
  carvedRough = clamp(0.36 + 0.14 * fibre + 0.25 * pores, 0.2, 0.9);
  carvedHeight = -pores * 0.0008 + fibre * 0.0003;`)

/** Corcho aglomerado: gránulos de tonos distintos y lenticelas oscuras. */
export const createCorkMaterial = () => carved(new MeshStandardMaterial({ roughness: 0.92, metalness: 0 }), 'cork', /* glsl */ `
  vec3 p = vObject * 22.0;
  p += (vec3(dnNoise3(p * 1.7), dnNoise3(p * 1.7 + 9.0), dnNoise3(p * 1.7 + 21.0)) - 0.5) * 0.7;
  vec3 cell = floor(p);
  float d1 = 9.0, d2 = 9.0;
  vec3 best = cell;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 id = cell + vec3(x, y, z);
    vec3 d = id + 0.15 + 0.7 * dnHash33(id) - p;
    float dd = dot(d, d);
    if (dd < d1) { d2 = d1; d1 = dd; best = id; } else if (dd < d2) d2 = dd;
  }
  float border = sqrt(d2) - sqrt(d1);
  float id = dnHash31(best);
  vec3 c = mix(vec3(0.36, 0.225, 0.125), vec3(0.53, 0.36, 0.215), id);
  c = mix(c, vec3(0.30, 0.165, 0.08), step(0.9, dnHash31(best + 40.0)));
  c *= 0.84 + 0.32 * dnNoise3(vObject * 70.0);
  float pit = smoothstep(0.71, 0.8, dnFbm3(vObject * vec3(11.0, 24.0, 11.0) + 7.0));
  c *= mix(0.8, 1.0, smoothstep(0.0, 0.2, border));
  c *= 1.0 - 0.72 * pit;
  diffuseColor.rgb = c;
  carvedRough = 0.93;
  carvedHeight = smoothstep(0.0, 0.25, border) * 0.0016 - pit * 0.011 + dnNoise3(vObject * 70.0) * 0.002;`)
