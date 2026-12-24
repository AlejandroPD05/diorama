import type { BufferGeometry } from 'three'
import { smoothstep } from '@/core/math'
import { bladeGeometry } from '../../core/leafGeometry'
import { bakeLeaf, line, voronoi, type LeafMaps } from '../../core/textures'

/**
 * Lámina de cárice: acanalada, de lados paralelos y punta muy larga. Con tres columnas basta para la quilla; los dos
 * lomos de la sección en M los pone el relieve. Ensanchada y corta sirve de utrículo en las espigas.
 */
export function sedgeBlade(): BufferGeometry {
  return bladeGeometry({
    rows: 10, half: 1,
    width: (s) => 0.0135 * (0.72 + 0.28 * smoothstep(0, 0.22, s)) * Math.pow(1 - Math.pow(s, 1.9), 0.85),
    keel: 0.62, cup: 0, wave: 0.12, waves: 1.6,
  })
}

/** Nervios paralelos y vetas largas; el tono apenas cambia a lo ancho. */
export function sedgeMaps(): LeafMaps {
  return bakeLeaf(256, (u, v) => {
    const a = Math.abs(u)
    const mid = line(a, 0.05, 0.07)
    const f = Math.abs(a * 7 - Math.round(a * 7))
    const vein = line(f, 0.1, 0.25) * smoothstep(0.08, 0.16, a)
    const c = voronoi(u * 7, v * 9, 401)
    const ridge = Math.sin(Math.min(1, a * 1.02) * Math.PI)
    return { vein: Math.max(mid * 0.8, vein * 0.34), tone: 0.3 + c.tone * 0.4, variegation: smoothstep(0.86, 1, a), height: ridge * 1.6 - vein * 0.12 }
  }, 6)
}

/** Vaina parda en la base, penumbra dentro de la mata y paja, no hojarasca, al secarse. */
export const SEDGE_FINISH = /* glsl */ `
  float t = vFlora.y;
  vec3 straw = mix(vec3(0.33, 0.235, 0.115), vec3(0.5, 0.39, 0.2), clamp(mottle * 0.6 + fract(vPhase * 5.1) * 0.5, 0.0, 1.0));
  // Se seca de la punta hacia la base.
  float dry = smoothstep(0.0, 0.35, vTone.y * 1.35 - (1.0 - t));
  diffuseColor.rgb = mix(diffuseColor.rgb, straw * (0.85 + 0.25 * vein) * mix(0.3, 1.0, vTone.w), max(dry, necrosis));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.1, 0.05), smoothstep(0.09, 0.0, t) * 0.8);
  diffuseColor.rgb *= mix(0.32, 1.0, smoothstep(0.0, 0.42, t));
`
