# DIORAMA — Estado de ejecución

- **Etapa actual:** 10 — ampliaciones tras la 1.0.0 (tabla en MASTER_TASKS). Terminada: versión 1.1.0.
- **Último bloque completado:** E10-12 — revisión independiente, correcciones y publicación.
- **Tarea en curso:** ninguna.
- **Próxima tarea:** ninguna pendiente. Lo que queda sin verificar exige aparatos o personas: ver TEST_REPORT.

## Archivos

Entradas: `src/app/App.tsx`, `src/graphics/DioramaScene.tsx`, `src/ecology/index.ts`, `src/state/studio.ts`, `src/state/editor.ts`, `src/state/layout.ts`, `src/state/projects.ts`, `src/persistence/project.ts`.

## Pruebas ejecutadas

278 unitarias, 63 de interacción en Chromium y el recorrido de aceptación en Firefox, superadas; tipos, lint, compilación y uso sin conexión sin errores. Detalle en TEST_REPORT.md.

## Errores conocidos

- Aviso de consola `THREE.Clock … deprecated`: lo emite React Three Fiber 9.8; no hay versión que lo evite con Three 0.187.
- El agua que supera la capa de drenaje se acumula: se avisa, pero solo sale abriendo la tapa (D43).
- Mover una charca con el ratón deja su hueco anterior en el terreno (D22).
- En Firefox la primera carga tarda unos 13 s en desarrollo.

## Bloqueos y decisiones pendientes

Ninguno. Código en `AlejandroPD05/diorama`; cada subida a `main` se prueba y se publica en https://alejandropd05.github.io/diorama/.
