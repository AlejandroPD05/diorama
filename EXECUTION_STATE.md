# DIORAMA — Estado de ejecución

- **Etapa actual:** proyecto terminado, versión 1.0.0. Todas las tareas de MASTER_TASKS están validadas.
- **Último bloque completado:** 6 — pantallas pequeñas, accesibilidad, riego en un punto, sombra de contacto, carga y aceptación final.
- **Tarea en curso:** ninguna.
- **Próxima tarea:** ninguna pendiente de la especificación. Ampliaciones posibles en [docs/FINAL_REPORT.md](docs/FINAL_REPORT.md).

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
