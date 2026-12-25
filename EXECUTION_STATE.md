# DIORAMA — Estado de ejecución

- **Etapa actual:** 13 — cuidar mejor. Terminada: versión 1.5.0.
- **Último bloque completado:** E13 — avances de días con resumen, poda, previsión del riego, necesidades de cada planta, salida para un terrario sin vida, Observar con mandos e imagen que sigue al reloj sin tarjeta gráfica.
- **Tarea en curso:** ninguna.
- **Próxima tarea:** ninguna pendiente. Lo que queda sin verificar exige aparatos o personas: ver TEST_REPORT.

## Archivos

Entradas: `src/app/App.tsx`, `src/graphics/DioramaScene.tsx`, `src/graphics/pace/`, `src/state/quality.ts`, `src/ecology/index.ts`, `src/state/studio.ts`, `src/state/editor.ts`, `src/state/layout.ts`, `src/state/projects.ts`, `src/persistence/project.ts`.

## Pruebas ejecutadas

402 unitarias, 87 de interacción en Chromium y el recorrido de aceptación en Firefox y en WebKit, superadas; tipos, lint, compilación y uso sin conexión sin errores. Detalle en TEST_REPORT.md.

## Errores conocidos

- Aviso de consola `THREE.Clock … deprecated`: lo emite React Three Fiber 9.8; no hay versión que lo evite con Three 0.187.
- Si se edita código con el servidor de desarrollo abierto, las pruebas que importan módulos cargan una segunda copia y fallan: hay que reiniciarlo.
- En móviles, el botón de calidad de la barra no cabe: tras pulsar «Entendido», el diálogo de calidad no se puede abrir.
- En Firefox la primera carga tarda unos 13 s en desarrollo.

## Bloqueos y decisiones pendientes

Ninguno. Código en `AlejandroPD05/diorama`; cada subida a `main` se prueba y se publica en https://alejandropd05.github.io/diorama/.
