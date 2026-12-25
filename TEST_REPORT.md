# DIORAMA — Informe de pruebas

Última ejecución: 2026-12-25, versión 1.5.0. Windows 11, RTX 3060, Chromium, Firefox y WebKit de Playwright con GPU.

| Comprobación | Resultado |
| --- | --- |
| `npm run typecheck` y `npm run lint` | Sin errores |
| `npm test` | 402 de 402 (43 archivos, 1 min en dos mitades simultáneas) |
| `npm run test:e2e` | 87 de 87 |
| `npm run test:e2e:firefox` | 1 de 1: el recorrido de aceptación completo |
| `npm run test:e2e:webkit` | 1 de 1: el mismo recorrido, sin errores de consola |
| `npm run build` | Correcto: interfaz 189 kB gzip, escena 348 kB gzip y tres workers |
| `node scripts/offline.mjs` | Funciona con el servidor devolviendo 503 y con el servidor apagado; el manifiesto es instalable |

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

## Ampliaciones de la 1.1.0

| Ampliación | Prueba |
| --- | --- |
| Archivos de proyecto | `projects.spec.ts` (importar en un navegador vacío da un proyecto idéntico), `projects.test.ts` |
| Fauna, especies y biomas | `fauna.test.ts`, `species.test.ts`, `biomes.test.ts`, `biomes.spec.ts` |
| Calibración | `calibration-fit.test.ts` recupera los factores de un terrario simulado con ruido; `calibration.test.ts`, `readings.test.ts`, `calibration.spec.ts` |
| Fotografía, CSV y enlaces | `extras.spec.ts`, `history-csv.test.ts`, `share.test.ts` |
| Sonido | `ambience.test.ts`, `extras.spec.ts`; el nivel se midió en una grabación interna, nadie lo ha escuchado |

## Ampliaciones de la 1.5.0

| Ampliación | Prueba |
| --- | --- |
| Avances de días y resumen | `skip.test.ts`, `clock.test.ts`, `studio.spec.ts` |
| Poda | `prune.test.ts` (la materia se conserva), `undo-ecology.test.ts` |
| Previsión del riego y necesidades | `watering-preview.test.ts` (lo previsto es lo que resulta), `vegetation.test.ts` |
| Terrario sin vida | `aftermath.test.ts` |
| Archivos con cifras imposibles | `persistence.test.ts` |
| Alba, desierto y verdín | `scene.test.ts` y capturas |
| Sin tarjeta gráfica: imagen que sigue al reloj, remate, colocar y «Proyectos» | `pace.test.ts`, `software.spec.ts` |

Medido sin tarjeta gráfica en un Ryzen 9 3900X, 1600×850: a 20× y 100×, una imagen cada 0,6 s con la página a unos 50 fotogramas por segundo; tras un avance de días, la definida al cabo de un segundo; lo colocado, en 0,5 s; al modelar, cuatro imágenes por segundo; «Proyectos», lista en 31 ms y miniatura en 0,4 s. Si se gira deprisa justo después de editar, durante unos segundos tres de cada diez imágenes salen de una vista a más de 25° y se deforman algo.

## Revisión independiente de la 1.5.0

Tres revisores (tiempo y proyectos, ecología y paneles, dibujo), que comprobaron sus hallazgos con sondeos propios, y una comprobación del autor. 11 defectos, todos corregidos.

- Con prueba automática: un proyecto con podas abierto por la versión anterior perdía su simulación (el formato pasa a la versión 5), luz y sombras de otra hora al frenar sin tarjeta gráfica, racha perdida al sustituir una planta muerta, poda deshecha a medias si la planta ya había muerto, consejo de retirar un agua que no sobra, causa «principal» de muerte en caso de empate, y resumen que decía que empeoraba una planta ya muerta.
- Revisado en capturas: miniatura con la cámara muy cerca y aviso de por qué se detiene el tiempo en Observar.
- Corregido leyendo el código, sin prueba propia: foco tras podar desde un diagnóstico y guía verde que tardaba en irse en equipos lentos.
- Encontrado por el autor: con el tiempo en marcha, un avance de días podía pasarse unos minutos. Tiene prueba.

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

Repetido en la 1.1.0, en la demostración tropical con fauna: 60 fotogramas por segundo a 1× y 100× (p99 de 16,8 ms, sin tareas largas), 30 días en 3,5 s, 57 llamadas y 1,33 M de triángulos, y 35 geometrías antes y después de 12 cambios de recipiente.

## Revisión independiente de la 1.1.0

Tres revisores (modelo, interfaz, gráficos) y un verificador. 22 hallazgos: 21 reales, dos de ellos repetidos, y 1 sin efecto visible. Todos están corregidos.

- Con prueba automática: año mal escrito, lecturas del mismo minuto, columnas, horas y comillas del CSV, sustrato medido más tarde, humedad mantenida, fauna y tamaños al reiniciar, ajuste caducado, ajuste activo oculto, diálogo abierto al llegar un enlace, foco en la calibración, proyecto renombrado con un enlace pendiente, sonido del riego, hiedra y servidor caído.
- Revisado en capturas: tapas de la cúpula y del rectangular.
- Sin prueba propia: huella de `index.html` en la versión sin conexión y animales al estrechar el recipiente.
- Encontrado al repetir la aceptación casi cincuenta veces: lo arrastrado se quedaba corto con el equipo cargado (tiene prueba, y falla sin el arreglo), y tres comprobaciones de la propia prueba dependían del azar.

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

## Fluidez en la 1.3.0

Hasta la 1.2.0 solo se medía con la tarjeta gráfica y a 60 Hz. Con la aceleración por hardware desactivada el navegador dibuja con el procesador. Medido en Brave a 1920×950, Ryzen 9 3900X y RTX 3060:

| | 1.2.0 | 1.3.0 |
| --- | --- | --- |
| Con tarjeta gráfica, pantalla de 164 Hz | 165 por segundo | 165 por segundo, también al girar y a 100× (peor fotograma, 14 ms) |
| Sin ella, en reposo (respuesta de la página) | 1 por segundo | 54–60 por segundo |
| Sin ella, al girar la cámara | 1 por segundo | 7–8 por segundo, a menor resolución |

En la 1.3.1, sin tarjeta gráfica, a 1888×890 con el terrario desértico. **Estas cifras, y la de girar de la tabla anterior, cuentan fotogramas de la página y no imágenes nuevas: son demasiado altas.** Las buenas están en el apartado siguiente.

| | 1.3.0 | 1.3.1 |
| --- | --- | --- |
| Acercar | 7 por segundo, a bloques | 53 por segundo, nítido |
| Alejar | 10 por segundo, a bloques | 33–48 por segundo, nítido |
| Girar | 14 por segundo, a bloques | 12 por segundo, suavizado |

Al soltar, definir la imagen detiene la página entre 0,5 y 0,8 s.

- Página frenada a propósito a 15 por segundo: baja cinco escalones y pasa a ligera a los 16 s.
- En ligera se ha comprobado colocar, el anillo del pincel, el cambio de apariencia, la tapa y la fotografía.
- Sin comprobar: gráficos integrados reales. El ajuste automático está pensado para ellos, pero aquí solo hay una RTX 3060.

## Fluidez sin tarjeta gráfica en la 1.4.0

Imágenes nuevas del terrario por segundo, contadas al dibujarse en el lienzo. Brave con `--disable-gpu`, 1888×890, dos medidas o más por caso, versión compilada:

| | 1.3.1 | 1.4.0 |
| --- | --- | --- |
| Girar, desierto | 6–8,5 (mediana 130–194 ms) | 38–39 (mediana 26 ms, p95 28–33, peor 49) |
| Girar, bosque tropical | sin medir | 41–42 (mediana 24 ms, p95 25–31, peor 52) |
| Acercar y alejar | 9–12 | 30–35 |
| Girar a 100× | sin medir | 19 (mediana 48 ms, peor 125) |
| Pausa al soltar | 0,5–0,8 s | un tirón de 70–86 ms; la imagen definida llega unos 2 s después |
| Reposo, a 100× y en observación | sin medir | la página, a 60; peor fotograma, 65 ms |

- Con tarjeta gráfica sigue a 160–165 por segundo, quieta, girando y a 100×.
- Los reflejos sumados se compararon con los originales en las seis caras y los seis niveles: diferencia media de 0,0001 y máxima de 0,004.
- Dos revisores y un verificador leyeron el código: 15 hallazgos, 13 reales (nueve defectos distintos) y 2 ya resueltos. Los nueve están corregidos. Comprobado en capturas: alejarse de un primer plano, girar durante el cambio de apariencia y cambiar el tamaño sin cambiar la proporción. Sin prueba propia: guía de colocación tardía, malla cambiada a mitad de una imagen, borde de la mesa sin guardar y luz constante mientras se dibuja.
- Límites: al moverse la imagen es algo más blanda y el brillo rasante de la mesa oscura vuelve al parar; en giros bruscos justo después de un cambio se ven zonas estiradas hasta que llega la vista nueva.

## Problemas conocidos resueltos en la 1.2.0

- **Charcas:** `ponds.test.ts` comprueba que el terreno vuelve a ser exactamente el que era al quitar las charcas, con cinco grosores de sustrato y charcas que se pisan; que un hueco rellenado con el pincel no deja montículo; que una charca lejana no se toca; y que los proyectos antiguos, los de sustrato muy fino y los que traen el dato dañado se abren. `editor.test.ts` cubre mover, encoger y quitar, y `editor.spec.ts` lo repite arrastrando con el ratón.
- **Agua sobrante:** `water.test.ts` comprueba que solo sale lo que sobra, que el balance cuadra y que sin sobrante no se apunta nada. `studio.spec.ts` lo hace con el botón y lo busca en el historial.
- **Bienvenida:** capturas con el contraste local multiplicado por doce, antes y después.
- La batería completa encontró dos fallos más, corregidos y con prueba propia: quitar cualquier elemento ahondaba la charca de la demostración (de este mismo bloque), y una muerte tardaba hasta una hora simulada en llegar a los diagnósticos (anterior; lo destapó WebKit).
- Una revisión independiente encontró diez defectos antes de publicar. Uno era grave: con sustrato muy fino, el proyecto se guardaba con un dato que impedía abrirlo. Nueve están corregidos; seis de ellos eran del relleno de charcas, que se rehízo. Queda sin tocar que dos charcas muy juntas se fundan en una, como en versiones anteriores.
- El texto de la bienvenida se revisó en capturas a 768×1024, 844×390 y 1440×900.

## Sin verificar

- Un dispositivo táctil real: los toques están emulados. Recorrer las gráficas con el dedo.
- La aplicación con un lector de pantalla.
- Otras tarjetas, gráficos integrados, móviles y Safari en un aparato de Apple. En Firefox y en WebKit, solo el recorrido de aceptación.
- La exactitud del modelo frente a un terrario real: sus parámetros son verosímiles, no medidos. La calibración se ha probado con lecturas simuladas, no con un termohigrómetro.
- El sonido ambiental, escuchado por una persona.
