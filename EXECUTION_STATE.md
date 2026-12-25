# DIORAMA — Estado de ejecución

- **Etapa actual:** 12 — fluidez. Terminada: versión 1.4.0.
- **Último bloque completado:** E12 — calidad ligera sin tarjeta gráfica, ajuste automático, aviso de aceleración desactivada y movimiento fluido en ligera.
- **Tarea en curso:** ninguna.
- **Próxima tarea:** ninguna pendiente. Lo que queda sin verificar exige aparatos o personas: ver TEST_REPORT.

## Archivos

Entradas: `src/app/App.tsx`, `src/graphics/DioramaScene.tsx`, `src/graphics/pace/`, `src/state/quality.ts`, `src/ecology/index.ts`, `src/state/studio.ts`, `src/state/editor.ts`, `src/state/layout.ts`, `src/state/projects.ts`, `src/persistence/project.ts`.

## Pruebas ejecutadas

320 unitarias, 69 de interacción en Chromium y el recorrido de aceptación en Firefox y en WebKit, superadas; tipos, lint, compilación y uso sin conexión sin errores. Detalle en TEST_REPORT.md.

## Errores conocidos

- Aviso de consola `THREE.Clock … deprecated`: lo emite React Three Fiber 9.8; no hay versión que lo evite con Three 0.187.
- Si se edita código con el servidor de desarrollo abierto, las pruebas que importan módulos cargan una segunda copia y fallan: hay que reiniciarlo.
- En Firefox la primera carga tarda unos 13 s en desarrollo.

## Bloqueos y decisiones pendientes

Ninguno. Código en `AlejandroPD05/diorama`; cada subida a `main` se prueba y se publica en https://alejandropd05.github.io/diorama/.
