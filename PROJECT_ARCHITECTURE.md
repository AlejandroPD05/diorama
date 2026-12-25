# DIORAMA — Arquitectura

React 19 · TypeScript 6 estricto · Vite 8 · Three 0.187 · React Three Fiber 9 · Zustand 5 · Tailwind 4 · GSAP · Vitest · Playwright.

## Capas

```
core/      azar con semilla, ruido, interpolación           sin dependencias
domain/    tipos, recipientes, relieve, especies, biomas,   → core
           lecturas reales
audio/     qué suena según el terrario y su síntesis        → core, domain, ecology
ecology/   motor ecológico: funciones puras sobre EcoState  → core, domain
state/     reloj, almacenes Zustand, proyectos, guía        → ecology, domain, persistence, audio
graphics/  escena R3F: container, terrain, water,           → domain, lectura de EcoState
           lighting, elements, shared
ui/, app/  interfaz y composición                           → state
persistence/  formato versionado, almacén y enlaces         → ecology, domain
```

ESLint impide que `core`, `domain` y `ecology` importen React, Three, Zustand o capas superiores, y que usen `Math.random`.

## Datos

- **`DioramaDesign`** ([src/domain/types.ts](src/domain/types.ts)): lo que decide el usuario: recipiente, capas, relieve, elementos y ambiente. **Inmutable**: cada edición crea un objeto nuevo. El motor y la escena guardan en caché la geometría derivada por identidad del objeto.
- **`EcoState`** ([src/ecology/types.ts](src/ecology/types.ts)): estado del ecosistema. JSON plano y **mutable**; vive fuera de Zustand.
- Unidades: 1 = 1 dm, 1 dm³ = 1 L, tiempo en minutos simulados.

## Flujo por fotograma

1. `startSimulation` mide el tiempo real y `SimulationClock` lo convierte en pasos fijos de 10 min, con 7 ms de presupuesto por fotograma.
2. Cada paso llama a `stepEcosystem(eco, design)`.
3. Los componentes 3D leen `getEco()` en `useFrame` y suavizan. No provocan renders de React.
4. La interfaz recibe una instantánea (`snapshot`) como máximo cuatro veces por segundo.
5. En un avance de días, `state/skip.ts` apunta lo ocurrido y dice si hay que detenerse; el mismo bucle lo abre y lo cierra, y pausa con la última muerte. `ui/skip.ts` y `ui/SkipReport.tsx` lo cuentan.

Editar: `setDesign(design)` → `syncEcoState` conserva plantas y balance de agua → React propaga el diseño y cada sistema gráfico actualiza solo lo que cambió.

## Gráficos

- Orden de transparentes en `RENDER_ORDER`: cristal posterior → agua → vaho → cristal frontal.
- La vegetación va instanciada por especie. Cada objeto seleccionable lleva `userData.elementId`; `elementIdOf` lo resuelve.
- API para el editor: `ElementGhost`, `groundTransform`, `surfaceNormalAt` y eventos de puntero en `TerrainMesh` y `TerrariumElements`.

## Editor

- `domain/catalog.ts`: qué se puede colocar. `domain/extent.ts`: envolventes y macizos. `domain/placement.ts`: validación, hueco libre y cambio de recipiente. `domain/ponds.ts`: excavación y relleno de charcas. Todo puro y probado sin navegador.
- `state/editor.ts`: herramienta activa, selección y borrador (`draft`, el elemento en vilo). Toda edición del usuario pasa por `useStudio.edit`, que la registra en `state/history.ts`. `setDesign` no deja rastro en el historial. `planted` es lo último colocado: mientras el puntero sigue encima, `glide` no mueve el borrador ni avisa. `landing` es lo último soltado: en ligera se dibuja como guía hasta que `LightPace` lo da por visto (`land`).
- Cada paso del historial guarda también su efecto sobre los depósitos (`ecology/effect.ts`): deshacer lo resta y rehacer lo suma, haya pasado o no el tiempo. Dice también cómo cambió cada planta (tamaño, poda o renovación) y lleva los sucesos de poda.
- Los cambios continuos comparten clave (`gesto:n` en arrastres) y se deshacen de una vez.
- `graphics/editor/`: `useSceneEditing` traduce el puntero y las flechas; `SelectionMarker` y `GroundRing` dibujan las guías.
- `ui/library/`, `ui/Inspector.tsx` y `ui/useEditorKeys.ts`: biblioteca, propiedades y atajos.
- `studio` y `stage` son uniformes de módulo: solo puede haber un Canvas a la vez.

## Distribución y accesibilidad

- `state/layout.ts` decide si los paneles son laterales u hojas. Su condición es la contraria de la variante `studio` de `styles.css`: hay que cambiar las dos a la vez. `short` es para alturas de menos de 560 px.
- `ui/focus.ts`: `useFocusReturn` lleva el foco a un panel cuando desaparece el control que lo tenía.
- `state/quality.ts`: calidad elegida y detección de dibujo por software. `graphics/shared/detail.ts` la lleva a los constructores de mallas; cambiarla monta otra escena.
- `graphics/pace/`: `FullPace` mide y ajusta resolución y sombras (`tuner.ts`, sin Three); `LightPace` dibuja a demanda. `KeyView` dibuja una vista por trozos (`chunks.ts`, sin Three) con su profundidad; `Relief` la mira desde otra posición; `ring.ts` (sin Three) y `orbit.ts` deciden qué vistas preparar; `Surroundings` pone la mesa guardada y el fondo, y `Glass`, el cristal en vivo. Las mallas nuevas se reparten por capas según `renderOrder` (`layersOf`). Quien pinte en el lienzo algo que no es la vista debe marcar `pace.repaint`. Mientras `pace.exposing`, `SceneLighting` no mueve la luz; mientras `pace.racing`, la lleva de golpe a su hora. `renewal.ts` (sin Three) decide cuándo hace falta otra imagen porque ha pasado el tiempo. `pace.portrait` compone la miniatura con lo ya dibujado.
- `graphics/framing.ts`: encuadre del recipiente, común a la cámara y a las miniaturas.

## Riego y suelo

- Herramienta `water` de `state/editor.ts`: punto (`aim`), dosis y último riego (`pour`), con la humedad de antes y después, que `graphics/water/WaterDrops.tsx` ilustra dentro de `editor-overlay`. El agua la reparte `ecology/water.ts`; `soilAfterWatering` y `litersFor` prevén un riego sobre una copia.
- `terrain/contactField.ts` dibuja la sombra de contacto en una textura de 192²; `terrain/ecoField.ts`, la humedad y la materia orgánica.
- `terrain/bakeGround.ts` calcula las texturas del suelo sin depender de Three; `bakeGround.worker.ts` lo ejecuta en otro hilo.
- Los materiales del suelo se crean una vez. `applyGround` cambia sus uniformes; rehacerlos obligaría a recompilar.

## Información del ecosistema

- `ecology/history.ts` toma una muestra por hora; `ecology/diagnosis.ts` actualiza `EcoState.diagnoses`; `ecology/assessment.ts` calcula salud, estabilidad y evolución. El motor da causas y cifras, nunca frases.
- `ui/diagnosis.ts` y `ui/history/events.ts` las ponen en palabras. Un tipo nuevo de diagnóstico o de suceso no compila hasta tener su texto.
- `ui/history/series.ts`: periodos, resúmenes de 24 h y escalas, sin React. `Chart.tsx` solo dibuja.
- `plantConditions` (`ecology/engine.ts`) da lo que recibe cada planta; `needsOf` y `describeNeed` (`ui/vegetation.ts`) lo comparan con lo que pide, y `ui/PlantNeeds.tsx` lo enseña.
- `ui/deaths.ts` (sin React) cuenta de qué murieron las plantas; `ui/Aftermath.tsx` y `ui/ReplaceDead.tsx` ofrecen salidas.
- `ui/Transport.tsx`: pausa y velocidades, comunes a la barra del tiempo y a `ui/ObserveBar.tsx`.
- `ui/Dialog.tsx`: base de los diálogos (foco, Esc y cierre al pulsar fuera).

## Modos y proyecciones

- El modo es del proyecto (`Project.mode`) y vive en `useStudio`. En el creativo, `startSimulation` no avanza el reloj y `getSceneLight` da a la escena la hora elegida.
- `ecology/balance.ts` cuenta la racha; `ecology/adjust.ts`, las intervenciones que no existen en un terrario real. `useStudio.shape` aplica las que se pueden deshacer. `ecology/prune.ts`, la poda, que sí existe, también pasa por ahí.
- `ecology/projection.ts` avanza una copia con el mismo motor. `state/projection.ts` lanza un worker por futuro y descarta el resultado si el ecosistema se sustituye (`epoch`).
- `ui/projection/outcome.ts` une lo medido y lo previsto sin mezclar tramos. El color `hypothesis` es exclusivo de lo calculado.
- `ui/history/Plot.tsx`: ejes comunes a historial y proyecciones.

## Proyectos

- `persistence/project.ts`: formato, `serializeProject` y `parseProject`. Este último valida todo, también que las cifras sean posibles, y nunca lanza: devuelve el proyecto o el motivo (`damaged`, `newer`).
- `persistence/store.ts`: `ProjectStore` sobre `localStorage`, con comprobación de revisión y tres fallos posibles (`full`, `unavailable`, `conflict`).
- `state/projects.ts`: proyecto abierto, estado del guardado, operaciones y `startAutosave`. El contenido vivo sigue en `useStudio` y en `getEco()`; `useStudio.load` sustituye ambos.
- `useStudio.changes` sube con cada decisión del usuario; el paso del tiempo se detecta comparando `eco.minutes`.
- `state/guide.ts`: pasos de la guía, cada uno con su condición sobre el estado real.

Cambiar el formato: subir `PROJECT_VERSION` y añadir en `MIGRATIONS` el paso desde la versión anterior. Un campo opcional nuevo no lo necesita: basta con validarlo en `readDesign`, como `biome` y `calibration`. `start` guarda la fauna y los tamaños del primer día; `firstDay` lo reconstruye al crear, reiniciar o recuperar un ecosistema dañado.

- `persistence/share.ts`: un terrario comprimido en la parte del enlace que va tras `#`. Cambiar su forma exige subir su propia `VERSION`. `useProjects.receive` lo lee y la bienvenida lo ofrece.

## Biomas y fauna

- `domain/biomes.ts`: capas, ambiente, especies y demostración de cada bioma. `biomeOf(design)` lo da siempre.
- `ecology/fauna.ts`: poblaciones por celda. `graphics/elements/ground/` dibuja una muestra de ellas.

## Calibración

`domain/readings.ts` lee y escribe el CSV; `ecology/calibration.ts` busca los factores en `state/calibration.worker.ts`; `design.calibration.fit` los guarda y `gridFor(design).factors` los lleva a `climate.ts`. Los valores neutros dejan el motor exactamente igual.

## Sonido, fotografía y uso sin conexión

- `audio/ambience.ts` traduce el estado a niveles, sin Web Audio; `audio/player.ts` los sintetiza; `state/sound.ts` los une cada 200 ms.
- `SceneHandle.photograph` redibuja la vista a 3840 px en el mismo lienzo y lo devuelve a su resolución antes de que el navegador pinte.
- `scripts/offline-plugin.ts` completa `sw.template.js` con los archivos de cada compilación. En desarrollo no se registra. `node scripts/offline.mjs` lo comprueba con el servidor apagado.

## Motor ecológico

Hipótesis, ecuaciones y parámetros en [docs/ECOLOGICAL_MODEL.md](docs/ECOLOGICAL_MODEL.md). Constantes en `src/ecology/params.ts`; especies en `src/domain/species.ts`.

## Ampliar

- Elemento nuevo: además del modelo y sus parámetros, añadirlo a `CATALOG` y `CORES`, y ejecutar `npm run thumbnails` con el servidor en marcha.

- **Especie**: entrada en `SPECIES` y su generador en `graphics/elements/plants/`.
- **Recipiente**: entrada en `CONTAINERS`, su `interiorRadiusAt` y su perfil en `graphics/container/profiles.ts`.
- **Bioma**: entrada en `BIOMES` y su escena en `domain/demo.ts`; el motor no cambia.
