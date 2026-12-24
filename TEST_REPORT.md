# DIORAMA — Informe de pruebas

Última ejecución: 2026-12-24, bloque 6 (versión 1.0.0). Windows 11, RTX 3060, Chromium y Firefox de Playwright con GPU.

| Comprobación | Resultado |
| --- | --- |
| `npm run typecheck` y `npm run lint` | Sin errores |
| `npm test` | 227 de 227 (24 archivos, 21 s) |
| `npm run test:e2e` | 45 de 45 (1,4 min) |
| `npm run test:e2e:firefox` | 1 de 1: el recorrido de aceptación completo (56 s) |
| `npm run build` | Correcto: interfaz 160 kB gzip, escena 316 kB gzip y dos workers de 36 y 5 kB |

## Aceptación (§23)

`acceptance.spec.ts` recorre los veinte pasos con ratón y teclado, sin tocar el estado por detrás: solo lo lee para comprobar. Guarda, cierra la página, abre otra y compara diseño y ecosistema. Las capturas de los pasos 6, 14, 15, 16 y 20 se revisaron a ojo.

## Requisitos de §16

| # | Requisito | Estado | Prueba |
| --- | --- | --- | --- |
| 1 | Sin riego se pierde humedad | Superada | `water.test.ts` |
| 2 | Más luz cambia el crecimiento | Superada | `plants.test.ts` |
| 3 | Una planta en buen ambiente crece | Superada | `plants.test.ts` (las seis especies) |
| 4 | Una planta en mal ambiente se deteriora | Superada | `plants-stress.test.ts` |
| 5 | La competencia frena a las vecinas | Superada | `plants.test.ts`, `overplanting.test.ts` |
| 6 | La descomposición cambia los nutrientes | Superada | `nutrients-fungi.test.ts` |
| 7 | La condensación devuelve agua | Superada | `water.test.ts` |
| 8 | Determinismo con la misma semilla | Superada | `determinism.test.ts` |
| 9 | Pausar detiene la evolución | Superada | `clock.test.ts`, `studio.spec.ts` |
| 10 | Acelerar no rompe la simulación | Superada | `clock.test.ts`, `studio.spec.ts` |
| 11 | Guardar y cargar conserva el estado | Superada | `persistence.test.ts` (idéntico al cargar y diez días después), `projects.test.ts`, `projects.spec.ts` (cierra la página sin esperar y compara diseño y ecosistema) |
| 12 | Añadir, seleccionar, transformar y eliminar | Superada | `editor.spec.ts` (11 pruebas con ratón y teclado reales), `editor.test.ts`, `placement.test.ts` |
| 13 | Condiciones locales distintas | Superada | `water.test.ts`, `plants.test.ts` |
| 14 | Diagnósticos con causas reales | Superada | `diagnosis.test.ts` (cada causa se provoca y se contrastan sus cifras; ninguna se repite en 45 días), `history.spec.ts` |
| 15 | El aspecto cambia con el estado | Superada | `appearance.test.ts` (tamaño, marchitez, color, caída de hojas y hundimiento salen del motor) y capturas de crecimiento, sequía y muerte |

## Requisitos de §13

| Requisito | Prueba |
| --- | --- |
| Tres modos con diferencias reales | `modes.test.ts`, `modes.spec.ts` (el tiempo no avanza en el creativo; el modo se guarda) |
| Experimentar con temperatura, humedad, luz, riego y nutrientes | `projection.test.ts` (los valores quedan donde se piden y el agua cuadra), `modes.spec.ts` |
| Las proyecciones salen del motor | `projection.test.ts`: con el mismo plan, proyección y realidad dan plantas e historial idénticos |
| Se distinguen de lo real y no lo alteran | `modes.spec.ts` compara el ecosistema antes y después; capturas en claro y oscuro |

## Pantallas y accesibilidad

| Requisito | Prueba |
| --- | --- |
| Sin solapes ni recortes, y con las tarjetas alcanzables | `compact.spec.ts` en nueve tamaños, de 360×640 a 1093×520 |
| Colocar, seleccionar y regar con toques | `compact.spec.ts`, táctil emulado |
| WCAG 2.2 AA en bienvenida, estudio y diálogos, en claro y oscuro | `accessibility.spec.ts` con axe |
| Construir y regar solo con teclado; el foco no se pierde | `accessibility.spec.ts` |
| Sin WebGL se explica el fallo y el tiempo avanza | `accessibility.spec.ts` |

## Mediciones

| Medida | Valor |
| --- | --- |
| Coste de GPU, 1440×900 | 2,1–3,2 ms por fotograma |
| Coste de GPU, 1920×1080 a 1,25 | unos 4,8 ms sin contar sombras; el valor completo dio 12,8 ms en una sola medición ruidosa |
| Fotogramas a 1× y a 100×, 1440×900 | 60 por segundo; mediana de 16,7 ms y p99 de 16,8 ms en ambos, sin tareas largas |
| Llamadas de dibujo y triángulos | 52 y 0,97 M; 1,4 M con plantas de 30 días |
| Avanzar 30 días | 1,8 s, a 60 fotogramas por segundo mientras tanto (2,8 s con el procesador más ocupado; 1,0 s en el bloque 1) |
| Proyección de 20 días (dos futuros) | 1,9 s en la versión compilada y 3,2 s en desarrollo, con el procesador al 100 % por otros programas; en hilos aparte |
| Primera imagen, versión compilada | 2,8 s en frío y 1,8 s la segunda vez, con el procesador al 80 %; el bloqueo más largo es de 0,7 s (antes 1,2 s) |
| Primera imagen en Firefox, desarrollo | 13 s: compila los shaders más despacio |
| Cambiar el grosor de una capa ocho veces | ningún shader recompilado (antes, cuatro por paso) |
| Memoria tras 12 cambios de recipiente (bloque 6) | sin crecimiento: 33 geometrías, 21 texturas, 33 programas |
| Memoria de GPU tras 24 cambios de recipiente y 8 vaciados | sin crecimiento: 33 geometrías, 20 texturas, 32 programas |
| Arrastrar un control ambiental | sin tareas largas |
| Arrastrar un helecho o un tronco, esculpir (90 fotogramas cada uno) | mediana y p95 de 16,7 ms |
| Escalar una roca en continuo | p95 de 16,8 ms, un fotograma aislado de 83 ms |
| Memoria tras 60 ciclos de colocar, seleccionar y eliminar | sin crecimiento: 38 → 39 geometrías, 20 texturas, 32 programas |
| Guardar un proyecto | 0,7 ms (bloque 3). Con 30 días de historial ocupa 134 kB con miniatura |
| Abrir un proyecto | 1,6 ms de datos |
| Abrir el diálogo con 22 proyectos | 52 ms |
| Capacidad del navegador | medida en el bloque 3, con 90 kB por proyecto: 56 proyectos antes de agotar la cuota; el siguiente avisa y no daña a los demás |
| Memoria tras 26 cambios de proyecto | sin crecimiento: 33 geometrías, 20 texturas, 32 programas |
| Contraste de gráficas y avisos | líneas 7,0:1 y 8,4:1; insignia «Grave» 4,8:1 y 7,2:1 (claro y oscuro) |
| Contraste del texto (bloque 1) | mínimo 5,6:1 en claro y 6,6:1 en oscuro |
| Pérdida y recuperación del contexto WebGL | la escena vuelve sin errores |

## Revisión independiente del bloque 6

Tres revisores (distribución, herramientas, gráficos) y un verificador. 18 candidatos: 16 reales y 2 descartados. Los 16 están corregidos, y los 2 descartados también se han reforzado.

- Con prueba automática: contenido inaccesible en ventanas bajas, barra superior cortada, radio del pincel que cerraba la hoja, foco perdido, riego en el borde de la esfera, punto de riego fuera del recipiente al deshacer y ecosistema parado sin WebGL.
- Medido aparte: recompilación al cambiar el grosor de una capa.
- Revisado en capturas: encuadre en tabletas y en apaisado bajo, y miniatura.
- Corregido leyendo el código, sin prueba propia: cantidad del botón «Regar» mientras se elige el punto, Intro mantenida, proyecciones en apaisado bajo, giro con movimiento reducido, sombra de plantas que se extienden y gotas sobre terreno alto.

## Revisión independiente del bloque 5

Tres revisores (motor, estado, interfaz) y un verificador, también sobre los diagnósticos y el historial del bloque 4. 19 candidatos: 15 reales, 4 duplicados. Los 15 están corregidos.

- Con prueba automática: deshacer resucitaba plantas, luz heredada al sustituir una planta, saltos a mano tomados por tendencias, costumbre de riego mal calculada, sala culpada de una sombra ya retirada, racha que sobrevivía a deshacer, descomposición sin anotar en la segunda muerte, proyección que sobrevivía a reiniciar, escena a oscuras en el modo creativo y evolución sin datos la primera semana.
- Revisados leyendo el código o en capturas, sin prueba propia: aviso de medias de 24 h, frases con cero o una planta, umbral de «relativamente estable», frases de problemas y texto de la próxima marca.
- Fallo propio encontrado en las capturas: preguntar por el valor que ya hay no se reconocía como seguir igual. Tiene prueba.

## Revisión del bloque 4

La hizo el propio autor, con capturas y sondeos del motor; no hubo revisores independientes. Encontró y corrigió, con prueba:

- La falta de luz aparecía y desaparecía a diario: 36 veces en 60 días.
- Con poca luz en la sala se culpaba a un objeto.
- Una planta encharcada ocultaba que también pasaba calor.
- Con todas las plantas muertas se anunciaban «condiciones estables».
- La humedad del sustrato se cortaba en el 100 %.
- La vista de 30 días terminaba en una caída falsa, y las horas del eje se pisaban.

## Revisión independiente del bloque 3

Tres revisores (datos, edición, interfaz) y un verificador señalaron 18 candidatos: 16 reales y 2 duplicados. Los 16 están corregidos.

- Con prueba automática: deshacer y depósitos, elemento fuera del recipiente, cámara bloqueada, tirador de tamaño, excavación de charcas, terreno sin sustrato, arrastre sin movimiento, elementos tapados, lista del inicio, renombrar un archivo dañado, flechas dentro del diálogo, Ctrl+S mientras se escribe, foco inicial, cierre accidental del diálogo foco tras cancelar y filtro que ocultaba los musgos.
- Las pruebas de la cámara, el tirador y los elementos tapados se ejecutaron también sin la corrección, y fallan.

## Sin verificar

- Un dispositivo táctil real: los toques están emulados. Recorrer las gráficas con el dedo.
- La aplicación con un lector de pantalla.
- Otras tarjetas, gráficos integrados, móviles y Safari. En Firefox, solo el recorrido de aceptación.
- La exactitud del modelo frente a un terrario real: sus parámetros son verosímiles, no calibrados.
