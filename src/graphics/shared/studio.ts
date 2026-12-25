import { Color, Vector3, Vector4 } from 'three'

/**
 * Estudio fotográfico procedural. Sus uniforms son objetos compartidos por referencia: los escribe
 * SceneLighting (luz), Backdrop (tema) y GlassContainer (apoyo del recipiente), y los leen el cristal,
 * el agua, el vaho y el mapa de entorno, de modo que los reflejos siempre concuerdan con la luz.
 * Los valores iniciales equivalen a mediodía.
 */
export const studio = {
  uSunDir: { value: new Vector3(-0.62, 0.65, 0.44).normalize() },
  uSunColor: { value: new Color(2.9, 2.75, 2.5) },
  uWindow: { value: new Color(4.6, 4.5, 4.3) },
  uRoom: { value: new Color(0.87, 0.825, 0.75) },
  uFloor: { value: new Color(0.3, 0.26, 0.21) },
  /** Irradiancia difusa aproximada, para superficies que no pasan por las luces de three. */
  uAmbient: { value: new Color(0.8, 0.78, 0.73) },
  uTime: { value: 0 },
}

/** Apoyo del recipiente activo: cota de la mesa y planta (halfX, halfZ, 1 = circular). */
export const stage = {
  uFloorY: { value: -0.34 },
  uFootprint: { value: new Vector4(1.6, 1.6, 1, 0) },
  /** 0 = tema claro, 1 = oscuro. */
  uDark: { value: 0 },
  /** 1 = la mesa se dibuja vista desde arriba, para guardarla en una textura (`lighting/bakedTable`). */
  uFlatten: { value: 0 },
}

export const STUDIO_GLSL = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uWindow;
uniform vec3 uRoom;
uniform vec3 uFloor;
uniform vec3 uAmbient;
uniform float uTime;

float studioWindow(vec3 d, float az, float halfW, float lo, float hi, float soft) {
  vec2 w = vec2(sin(az), cos(az));
  float f = dot(d.xz, w);
  if (f < 0.04) return 0.0;
  vec2 p = vec2(dot(d.xz, vec2(w.y, -w.x)), d.y) / f;
  vec2 c = vec2(0.0, 0.5 * (lo + hi));
  vec2 h = vec2(halfW, 0.5 * (hi - lo));
  vec2 q = abs(p - c) - h;
  float m = (1.0 - smoothstep(-soft, soft, q.x)) * (1.0 - smoothstep(-soft, soft, q.y));
  float bar = smoothstep(0.012, 0.012 + soft, abs(p.x)) * smoothstep(0.012, 0.012 + soft, abs(p.y - mix(lo, hi, 0.62)));
  return m * mix(0.35, 1.0, bar) * mix(0.72, 1.0, smoothstep(lo, hi, p.y));
}

/** Radiancia del estudio en la dirección d. */
vec3 studioRadiance(vec3 d, float soft) {
  vec3 c = mix(uFloor, uRoom, smoothstep(-0.4, 0.08, d.y));
  c *= mix(1.0, 1.3, smoothstep(0.35, 1.0, d.y));
  vec2 hd = normalize(d.xz + 1e-4);
  float toWin = dot(hd, vec2(-0.819, 0.574));
  c *= 0.8 + 0.36 * smoothstep(-0.9, 1.0, toWin);
  c += uWindow * studioWindow(d, -0.96, 0.4, -0.85, 1.35, soft);
  c += uWindow * 0.34 * studioWindow(d, 2.35, 0.3, -0.5, 1.2, soft * 1.5);
  c += uWindow * 0.16 * studioWindow(d, 0.95, 0.22, -0.6, 1.5, soft * 2.0);
  return c;
}
`
