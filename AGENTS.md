# DIORAMA — Normas para agentes

- Empieza por `EXECUTION_STATE.md` y `MASTER_TASKS.md`. La especificación es `docs/SPECIFICATION.md`. El producto se llama DIORAMA; no uses otro nombre.
- Antes de cerrar un bloque: `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:e2e`, `npm run build`, y mirar capturas con `scripts/capture.mjs`. Actualiza los seis documentos.
- `DioramaDesign` es inmutable y `EcoState` mutable: no los mezcles ni suscribas la escena al estado por React.
- `core`, `domain` y `ecology` no importan React ni Three. Nada de azar sin semilla.
- Three se queda en 0.187 y TypeScript en 6.0 (motivos en `DECISIONS.md`, D2 y D3).
- En las plantillas GLSL no pongas acentos graves dentro de los comentarios: cierran la cadena.
