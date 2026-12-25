# DIORAMA — Catálogo de tareas

Extraído de [docs/SPECIFICATION.md](docs/SPECIFICATION.md) (se cita la sección con §).
Estados: `PENDIENTE` · `EN CURSO` · `COMPLETADA` (código hecho) · `BLOQUEADA` · `VALIDADA` (comprobado que funciona).
Prioridad: P1 esencial, P2 importante, P3 complementaria.

## Etapa 0 — Auditoría

| ID | Tarea | Prio. | Depende de | Estado | Criterio de aceptación |
| --- | --- | --- | --- | --- | --- |
| E0-1 | Auditar repositorio y entorno | P1 | — | VALIDADA | Versiones, puertos, GPU y conflictos anotados en DECISIONS |
| E0-2 | Documentos de seguimiento (§17) | P1 | E0-1 | VALIDADA | Existen los seis documentos y permiten retomar sin el chat |

## Etapa 1 — Fundación

| ID | Tarea | Prio. | Depende de | Estado | Criterio de aceptación |
| --- | --- | --- | --- | --- | --- |
| E1-1 | Proyecto React/TS/Vite/Three/Zustand/Tailwind (§3) | P1 | E0 | VALIDADA | `typecheck`, `lint`, `test` y `build` en verde |
| E1-2 | Contratos de datos y frontera ecología/gráficos (§3) | P1 | E1-1 | VALIDADA | ESLint impide importar React/Three desde core, domain y ecology |
| E1-3 | Escena, cámara orbital, zoom y desplazamiento (§5) | P1 | E1-1 | VALIDADA | Se orbita sin atravesar la mesa; restablecer cámara funciona |
| E1-4 | Iluminación día/noche con sombras y reflejos (§2) | P1 | E1-3 | VALIDADA | Amanecer, mediodía y noche distinguibles y legibles |

## Etapa 2 — Experiencia gráfica

| ID | Tarea | Prio. | Depende de | Estado | Criterio de aceptación |
| --- | --- | --- | --- | --- | --- |
| E2-1 | Cuatro recipientes de cristal (§2) | P1 | E1-3 | VALIDADA | Transparencia estable desde cualquier ángulo; vegetación siempre visible |
| E2-2 | Terreno con estratos y humedad visible (§2, §4) | P1 | E1-3 | VALIDADA | Capas visibles por el lateral; seco y húmedo se distinguen |
| E2-3 | Seis especies con modelo propio (§4) | P1 | E1-3 | VALIDADA | Seis siluetas distintas; ninguna primitiva básica |
| E2-4 | Aspecto según estado ecológico (§4, §16.15) | P1 | E2-3, E4-6 | VALIDADA | Crecer, marchitarse, amarillear y morir se ven |
| E2-5 | Rocas, madera y raíces (§4) | P1 | E1-3 | VALIDADA | Tres variantes de roca y tres de madera, asentadas en el suelo |
| E2-6 | Zonas de agua (§4) | P1 | E2-2 | VALIDADA | El nivel sigue al modelo |
| E2-7 | Condensación visible y no permanente (§6.3) | P1 | E2-1, E4-4 | VALIDADA | Aparece y desaparece con `condensation` |
| E2-8 | Hongos y hojarasca (§6.8) | P1 | E4-7 | VALIDADA | Se dibujan solo los que existen en el modelo |
| E2-10 | Gravilla poco visible en la base de la esfera | P3 | E2-2 | VALIDADA | Los estratos se leen igual que en los otros recipientes |
| E2-9 | Oclusión ambiental (§2) | P2 | E2-2 | VALIDADA | Contacto con el suelo creíble dentro del presupuesto |

## Etapa 3 — Editor

| ID | Tarea | Prio. | Depende de | Estado | Criterio de aceptación |
| --- | --- | --- | --- | --- | --- |
| E3-1 | Catálogo de elementos (§8) | P1 | E2 | VALIDADA | Siete categorías con todos los elementos disponibles |
| E3-2 | Colocación sobre el terreno con fantasma y validación (§5) | P1 | E3-1 | VALIDADA | Respeta límites, altura, solapes y orientación; explica por qué no cabe |
| E3-3 | Selección individual (§5) | P1 | E2-3 | VALIDADA | Clic selecciona cualquier elemento; Esc deselecciona |
| E3-4 | Mover, rotar y escalar (§5) | P1 | E3-3 | VALIDADA | Sobre el terreno, con ratón y con valores numéricos |
| E3-5 | Duplicar y eliminar (§5) | P1 | E3-3 | VALIDADA | El duplicado busca hueco libre cercano |
| E3-6 | Deshacer y rehacer (§5) | P1 | E3-2 | VALIDADA | Ctrl+Z / Ctrl+Mayús+Z en toda operación de diseño |
| E3-7 | Editor de capas de sustrato (§4) | P1 | E3-1 | VALIDADA | Añadir, quitar, ordenar y cambiar grosor |
| E3-8 | Modelado del relieve (§4) | P1 | E2-2 | VALIDADA | Pincel de elevar y hundir |
| E3-9 | Cambio de recipiente (§8) | P1 | E2-1 | VALIDADA | Lo que no cabe se recoloca o se avisa |

## Etapa 4 — Motor ecológico

| ID | Tarea | Prio. | Depende de | Estado | Criterio de aceptación |
| --- | --- | --- | --- | --- | --- |
| E4-1 | Rejilla, paso fijo, semilla y estado serializable (§3, §6.9) | P1 | E1-2 | VALIDADA | Determinista y reanudable desde JSON (§16.8, §16.13) |
| E4-2 | Luz y sombra (§6.1) | P1 | E4-1 | VALIDADA | Más luz cambia el crecimiento (§16.2) |
| E4-3 | Temperatura (§6.2) | P1 | E4-1 | VALIDADA | Oscila con el día y varía por zonas |
| E4-4 | Ciclo del agua con conservación (§6.3, §6.4) | P1 | E4-1 | VALIDADA | Balance cerrado; sin riego se seca (§16.1); condensación retorna (§16.7) |
| E4-5 | Nutrientes y materia orgánica (§6.5) | P1 | E4-1 | VALIDADA | La descomposición cambia los nutrientes (§16.6) |
| E4-6 | Crecimiento, deterioro, competencia (§6.6, §6.7) | P1 | E4-2..5 | VALIDADA | §16.3, §16.4 y §16.5 |
| E4-7 | Hongos (§6.8) | P1 | E4-5 | VALIDADA | Solo con humedad y materia orgánica |
| E4-8 | Hipótesis, ecuaciones y parámetros documentados (§6) | P1 | E4-6 | VALIDADA | docs/ECOLOGICAL_MODEL.md coincide con el código |

## Etapa 5 — Tiempo e interacción

| ID | Tarea | Prio. | Depende de | Estado | Criterio de aceptación |
| --- | --- | --- | --- | --- | --- |
| E5-1 | Reloj con pausa, 1/5/20/100× y avance de días (§7) | P1 | E4-1 | VALIDADA | Independiente de FPS; no bloquea la interfaz (§16.9, §16.10) |
| E5-2 | Riego (§6.4) | P1 | E4-4 | VALIDADA | Regar sube la humedad del sustrato |
| E5-3 | Riego localizado sobre la escena | P2 | E3-2 | VALIDADA | Se riega donde se pulsa |
| E5-4 | Ajustes ambientales (§13) | P1 | E4 | VALIDADA | Cambiar un control altera el modelo |
| E5-7 | Abonar desde la interfaz (el motor ya lo admite) | P2 | E4-5 | VALIDADA | Repone nutrientes; sin ello una demo de un año decae |
| E5-8 | Exceso de riego: drenar o avisar al saturar | P1 | E6-4 | VALIDADA | No se acumula agua sin límite ni sin aviso |
| E5-5 | Modos creativo, ecosistema y experimentación (§13) | P1 | E5-4 | VALIDADA | Tres modos con diferencias reales |
| E5-6 | Proyecciones «¿y si…?» (§13) | P2 | E4 | VALIDADA | Se calculan con el motor y se distinguen de lo observado |

## Etapa 6 — Interfaz avanzada

| ID | Tarea | Prio. | Depende de | Estado | Criterio de aceptación |
| --- | --- | --- | --- | --- | --- |
| E6-1 | Barras superior e inferior y panel del ecosistema (§8) | P1 | E5 | VALIDADA | Datos reales, paneles plegables |
| E6-2 | Biblioteca con miniaturas, búsqueda y filtros (§8) | P1 | E3-1 | VALIDADA | Encontrar y colocar un elemento sin ayuda |
| E6-3 | Inspector del elemento seleccionado (§8) | P1 | E3-3 | VALIDADA | Nombre, categoría, estado, tamaño y propiedades |
| E6-4 | Diagnósticos (§9) | P1 | E4 | VALIDADA | Causa, gravedad, explicación e intervención; sin repetirse (§16.14) |
| E6-5 | Gráficos 24 h / 7 d / 30 d (§10) | P1 | E5 | VALIDADA | Seis magnitudes desde el historial real |
| E6-6 | Registro de sucesos (§10) | P1 | E4 | VALIDADA | Lista filtrable de sucesos del motor |
| E6-7 | Estado general: salud, estabilidad y evolución (§8) | P1 | E6-5 | VALIDADA | Fórmulas documentadas |
| E6-8 | Modo observación (§2) | P1 | E1-3 | VALIDADA | Sin interfaz; Esc vuelve |
| E6-9 | Bienvenida y guía contextual breve (§12) | P1 | E3, E7 | VALIDADA | Dos opciones; guía omitible |
| E6-10 | Apariencia clara y oscura, preferencias (§8) | P2 | E6-1 | VALIDADA | Persiste al recargar |
| E6-11 | Adaptación a pantallas pequeñas (§16) | P2 | E6 | VALIDADA | Usable a 390 px y 768 px |

## Etapa 7 — Persistencia

| ID | Tarea | Prio. | Depende de | Estado | Criterio de aceptación |
| --- | --- | --- | --- | --- | --- |
| E7-1 | Esquema versionado con migraciones y validación (§11) | P1 | E4-1 | VALIDADA | Un archivo dañado no rompe la aplicación |
| E7-2 | Guardar y cargar; autoguardado (§11) | P1 | E7-1 | VALIDADA | Cerrar y abrir recupera el estado exacto (§16.11) |
| E7-3 | Crear, duplicar, renombrar, eliminar y reiniciar (§11) | P1 | E7-2 | VALIDADA | Las siete operaciones, con confirmación al borrar |
| E7-4 | Indicador del estado de guardado (§8) | P1 | E7-2 | VALIDADA | Refleja el guardado real, incluidos los fallos |

## Etapa 8 — Calidad

| ID | Tarea | Prio. | Depende de | Estado | Criterio de aceptación |
| --- | --- | --- | --- | --- | --- |
| E8-1 | Pruebas unitarias §16.1–16.15 | P1 | E1–E7 | VALIDADA | Las quince ejecutadas en TEST_REPORT |
| E8-2 | Pruebas de interacción con Playwright (§16) | P1 | E3, E7 | VALIDADA | Añadir, seleccionar, transformar, eliminar, guardar y cargar (§16.12) |
| E8-3 | Rendimiento medido: 60 fps a 1440×900 (§15) | P1 | E2 | VALIDADA | Medido con GPU real y a 100× |
| E8-6 | Texturas procedurales en un worker | P3 | E8-3 | VALIDADA | La carga no bloquea el hilo principal ~1 s |
| E8-4 | Memoria estable al cambiar de proyecto (§15) | P1 | E7 | VALIDADA | `renderer.info.memory` vuelve al punto de partida |
| E8-5 | Accesibilidad de la interfaz | P2 | E6 | VALIDADA | Teclado, foco, contraste AA, movimiento reducido |

## Etapa 9 — Integración final

| ID | Tarea | Prio. | Depende de | Estado | Criterio de aceptación |
| --- | --- | --- | --- | --- | --- |
| E9-1 | Recorrido de aceptación §23 completo | P1 | Todas | VALIDADA | Los veinte pasos, automatizados y revisados a ojo |
| E9-2 | Informe final (§24) | P1 | E9-1 | VALIDADA | Distingue lo verificado de lo que no |

## Etapa 10 — Ampliaciones tras la 1.0.0

Pedidas por el usuario: publicar, hacer todas las ampliaciones mencionadas en el informe final y las que se nos ocurran. Se confirma y se publica al terminar cada una.

| ID | Tarea | Prio. | Depende de | Estado | Criterio de aceptación |
| --- | --- | --- | --- | --- | --- |
| E10-1 | Repositorio y publicación en GitHub Pages | P1 | E9 | VALIDADA | La web publicada carga, simula y proyecta sin errores |
| E10-2 | Exportar e importar proyectos como archivo | P1 | E7 | VALIDADA | Ida y vuelta idéntica; un archivo dañado se explica; importar nunca sustituye a otro proyecto |
| E10-3 | Fauna de suelo: colémbolos e isópodos | P1 | E4 | VALIDADA | Poblaciones que dependen de humedad y alimento, aceleran la descomposición, frenan los hongos y se extinguen con causa registrada; se ven en la escena |
| E10-4 | Especies de clima templado y desértico | P1 | E3 | VALIDADA | Modelo 3D, parámetros, miniatura y pruebas de cada una; las suculentas guardan agua y sufren con el aire saturado |
| E10-5 | Biomas: tropical, templado y desierto | P1 | E10-4 | VALIDADA | Se eligen al crear, cada uno con su demostración, que se mantiene sana 30 días |
| E10-6 | Calibrar con mediciones reales | P1 | E4 | VALIDADA | Con lecturas introducidas o importadas, el ajuste reduce el error, dice cuánto y se puede retirar |
| E10-7 | Fotografía en alta resolución | P2 | E2 | VALIDADA | Descarga un PNG de lo que se ve, sin interfaz |
| E10-8 | Exportar el historial en CSV | P2 | E6-5 | VALIDADA | Las cifras coinciden con las gráficas |
| E10-9 | Instalable y utilizable sin conexión | P2 | E10-1 | VALIDADA | Tras la primera visita, abre sin red |
| E10-10 | Sonido ambiental opcional ligado al ecosistema | P3 | E4 | VALIDADA | Apagado por defecto; cambia con la hora, el agua y la fauna |
| E10-11 | Compartir un terrario con un enlace | P2 | E10-2 | VALIDADA | El enlace reproduce el diseño en otro navegador |
| E10-12 | Revisión independiente y correcciones | P1 | Todas | VALIDADA | Hallazgos corregidos con prueba o descartados con motivo |

## Etapa 11 — Problemas conocidos

Los que quedaban anotados y no exigen aparatos ni personas.

| ID | Tarea | Prio. | Depende de | Estado | Criterio de aceptación |
| --- | --- | --- | --- | --- | --- |
| E11-1 | Mover o quitar una charca sin dejar hueco | P2 | E3 | VALIDADA | El terreno vuelve a ser el que era, también al cambiar de recipiente y en proyectos anteriores |
| E11-2 | Retirar el agua sobrante del drenaje | P2 | E4 | VALIDADA | Solo sale lo que sobra, el balance cuadra y queda en el historial |
| E11-3 | Fondo de la bienvenida sin rayas | P3 | E2 | VALIDADA | No se aprecian aristas ni escalones |
| E11-4 | Recorrido de aceptación en WebKit | P2 | E9-1 | VALIDADA | Los veinte pasos, sin errores de consola |

## Etapa 12 — Fluidez

| ID | Tarea | Prio. | Depende de | Estado | Criterio de aceptación |
| --- | --- | --- | --- | --- | --- |
| E12-1 | Escena ligera para equipos sin tarjeta gráfica | P0 | E2 | VALIDADA | En reposo la página responde a más de 20 fotogramas por segundo dibujando con el procesador |
| E12-2 | Calidad que se ajusta al equipo | P1 | E12-1 | VALIDADA | Baja por pasos si va lento, no oscila y se puede fijar a mano |
| E12-3 | Aviso de la aceleración desactivada | P0 | E12-1 | VALIDADA | Dice la causa y cómo arreglarla en cada navegador |
| E12-4 | Zoom nítido en calidad ligera | P1 | E12-1 | VALIDADA | Al acercar no se ven bloques ni se vuelve a dibujar el terrario en cada paso |
| E12-5 | Girar y acercar con fluidez sin tarjeta gráfica | P0 | E12-1 | VALIDADA | Girar pasa de 30 imágenes nuevas por segundo sin volver a dibujar el terrario |

## Etapa 13 — Cuidar mejor

| ID | Tarea | Prio. | Depende de | Estado | Criterio de aceptación |
| --- | --- | --- | --- | --- | --- |
| E13-1 | Detener un avance de días y contar lo que ha pasado | P1 | E4 | VALIDADA | Se detiene en el acto, y solo ante una muerte o un problema grave; el resumen coincide con el registro |
| E13-2 | Podar | P1 | E4 | VALIDADA | La materia se conserva, se deshace y no rompe el equilibrio |
| E13-3 | Prever el riego y enseñar lo que pide cada planta | P1 | E4 | VALIDADA | La humedad prevista es la que resulta |
| E13-4 | Salida para un terrario sin plantas vivas | P1 | E6 | VALIDADA | Dice cuándo y por qué, y ofrece replantar o volver al día 1 |
| E13-5 | Observar con el tiempo a mano | P2 | E7 | VALIDADA | Pausa y velocidad sin salir; los mandos se apartan y vuelven con ratón, toque o teclado |
| E13-6 | Plantar sin avisos falsos y archivos a prueba de cifras imposibles | P1 | E5 | VALIDADA | Ningún error al plantar seguido; un archivo dañado no estropea la simulación |
| E13-7 | Amanecer, desierto y verdín creíbles | P2 | E2 | VALIDADA | El alba no es más oscura que la medianoche; sin hojas de bosque sobre arena |
| E13-8 | Sin tarjeta gráfica, imagen que sigue al reloj y se remata al parar | P1 | E12-5 | VALIDADA | A 100× cambia más de una vez por segundo y ninguna imagen salta más de seis horas simuladas |
| E13-9 | Sin tarjeta gráfica, edición y proyectos sin tirones | P1 | E12-5 | VALIDADA | Lo colocado no desaparece y «Proyectos» se abre en menos de 0,4 s |
