# DIORAMA — Estado de ejecución

- **Etapa actual:** 10 — ampliaciones tras la 1.0.0 (tabla en MASTER_TASKS).
- **Último bloque completado:** E10-6 a E10-11 — calibración, fotografía, CSV, enlace, uso sin conexión y sonido.
- **Tarea en curso:** E10-12 — revisión independiente y correcciones.
- **Próxima tarea:** la siguiente PENDIENTE de la etapa 10, por orden. Al cerrar cada una: pruebas, documentación, commit y subida a `main`.

## Archivos

Entradas: `src/app/App.tsx`, `src/graphics/DioramaScene.tsx`, `src/ecology/index.ts`, `src/state/studio.ts`, `src/state/editor.ts`, `src/state/layout.ts`, `src/state/projects.ts`, `src/persistence/project.ts`.

## Pruebas ejecutadas

227 unitarias, 45 de interacción en Chromium y el recorrido de aceptación en Firefox, superadas; tipos, lint y compilación sin errores. Detalle en TEST_REPORT.md.

## Errores conocidos

- Aviso de consola `THREE.Clock … deprecated`: lo emite React Three Fiber 9.8; no hay versión que lo evite con Three 0.187.
- El agua que supera la capa de drenaje se acumula: se avisa, pero solo sale abriendo la tapa (D43).
- Mover una charca con el ratón deja su hueco anterior en el terreno (D22).
- En Firefox la primera carga tarda unos 13 s en desarrollo.

## Bloqueos y decisiones pendientes

Ninguno. Código en `AlejandroPD05/diorama`; cada subida a `main` se prueba y se publica en https://alejandropd05.github.io/diorama/.
