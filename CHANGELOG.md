# DIORAMA — Registro de cambios

## 1.5.0 — Cuidar mejor (2026-12-25)

### Añadido
- **Avanzar días:** se puede detener, y la barra dice hasta qué día llega. Al terminar, un resumen cuenta hojas nuevas, setas, muertes y cómo queda el suelo. Se para solo si muere una planta o aparece un problema grave, y ofrece seguir, ver la planta o ver los sucesos.
- **Podar:** la planta pierde un tercio de su tamaño y lo cortado abona el suelo. Se puede deshacer, queda en el historial y se ofrece cuando las plantas se estorban.
- **Riego:** antes de regar se ve cómo quedará el suelo, qué piden las plantas y, si conviene, una dosis mejor. Después, cuánto ha subido la humedad.
- **Necesidades:** al elegir o seleccionar una planta, una ficha compara la luz, el suelo, el aire y la temperatura que pide con los que hay.
- **Terrario sin vida:** el panel explica cuándo y por qué murieron las plantas, avisa de lo que hay que corregir y permite replantar las mismas, elegir otras o volver al día 1. El tiempo se detiene al morir la última.
- **Equilibrio:** aviso al cumplir 7, 30, 90, 180 y 365 días, y las cinco marcas a la vista.
- **Observar:** muestra día y hora, permite pausar y cambiar la velocidad, y los mandos se desvanecen a los tres segundos.

### Sin tarjeta gráfica
- La imagen sigue al reloj: a 20× y 100× cambia cada 0,6 s aproximadamente, y se ve pasar el día. Antes, una cada cuatro o seis segundos.
- Al detener el tiempo, la imagen quieta se remata con más resolución que la pantalla: desaparecen las motas en las hojas finas. Tarda unos seis segundos.
- Lo que se acaba de colocar o mover ya no desaparece medio segundo.
- Al modelar el terreno se ven unas cuatro imágenes por segundo.
- «Proyectos» se abre al momento; la miniatura llega después. Antes detenía la página.
- La bienvenida lo dice en una línea que se puede cerrar para siempre. Cómo activar la aceleración queda en el diálogo de calidad.
- Las gotas del riego también se ven caer.

### Cambiado
- Que las plantas se rocen ya no rompe el equilibrio mientras estén sanas.
- Las plantas muertas se pueden sustituir en cualquier modo, no solo en el creativo.
- El desierto ya no tiene hojas de bosque: hay más piedras y unos pocos palitos descoloridos.
- El verdín de piedras y troncos se seca cuando falta agua y reverdece al regar.

### Corregido
- El amanecer y el anochecer pasaban por un momento casi negro.
- Tras plantar salía un error en rojo por el siguiente ejemplar.
- Supr y Retroceso sobre un control deslizante borraban la planta seleccionada.
- Un archivo con cifras imposibles estropeaba la simulación. Ahora se conserva el terrario y el ecosistema empieza de nuevo.
- Con el tiempo en marcha, avanzar días podía pasarse unos minutos.
- Sustituir una planta muerta ponía a cero la racha de equilibrio.
- Sin plantas vivas, el estado general decía que la estabilidad era alta.

## 1.4.0 — Fluido sin tarjeta gráfica (2026-12-25)

### Cambiado
- Con la aceleración por hardware desactivada, girar la vista pasa de 6–8 a unas 40 imágenes por segundo, y acercar o alejar, de 9–12 a 30–35. La respuesta al empezar a mover es de 20–35 ms.
- Al soltar ya no se detiene la página medio segundo: la imagen definida se dibuja a trozos, con un único tirón de menos de 0,1 s.
- Con la cámara quieta se preparan vistas alrededor del terrario. Justo después de un cambio, y hasta que están listas (2–3 s), girar es algo menos fluido.
- Los reflejos del estudio se calculan una sola vez. Antes, cada cambio de luz sin tarjeta gráfica detenía la página unos 0,75 s.

### Corregido
- En calidad ligera las sombras podían quedarse con la luz de antes al cambiar la hora, la apariencia o la tapa.

### Aclaración
- Las cifras de fluidez al mover la vista de la 1.3.0 y la 1.3.1 contaban fotogramas de la página, no imágenes nuevas del terrario, y eran demasiado altas. Medido bien, en la 1.3.1 acercar iba a 9–12 por segundo y no a 50.

## 1.3.1 — Zoom nítido sin tarjeta gráfica (2026-12-25)

### Corregido
- En calidad ligera la imagen se veía a bloques al acercar, alejar, desplazar o girar la vista.
- En calidad ligera, la hora de la luz, el modo y algunas acciones no se veían hasta mover la cámara, y una selección hecha justo al soltar podía no dibujarse.
- El terrario queda en blanco menos tiempo si el controlador gráfico se reinicia.

### Cambiado
- Al acercar, alejar o desplazar en calidad ligera se recoloca la última imagen definida en vez de dibujar otra peor: se ve nítida y va a unas 50 por segundo en vez de 7–10.
- Al girar, la imagen provisional se amplía con suavizado. En reposo se dibuja a resolución completa y con los bordes limados.

## 1.3.0 — Fluidez (2026-12-25)

### Añadido
- La bienvenida avisa si el navegador no usa la tarjeta gráfica y explica cómo activarla en Brave, Chrome, Edge, Opera y Firefox.
- Calidad de la imagen: automática, alta o ligera, en la barra superior.
- Calidad ligera: un tercio de los mechones de musgo, malla más sencilla, sin brisa ni inercia de la cámara, y solo dibuja cuando hay algo nuevo que ver.

### Cambiado
- La calidad automática baja resolución y sombras por pasos si el equipo no llega a 45 imágenes por segundo, vuelve a subir si le sobra, y pasa a ligera si ni así se mueve.

### Corregido
- Con la aceleración por hardware desactivada la aplicación iba a un fotograma por segundo, sin decir por qué.

## 1.2.0 — Problemas conocidos (2026-12-25)

### Añadido
- Retirar el agua que no cabe en la capa de drenaje, con un botón bajo el riego que dice cuánta sobra. Queda anotado en el historial.
- El recorrido de aceptación también se prueba en WebKit, el motor de Safari.

### Corregido
- Mover, encoger o quitar una charca dejaba su hueco en el terreno. Al cambiar de recipiente también se quedaba uno.
- Una planta que moría justo antes de pausar salía como muerta en Vegetación, pero no en Diagnósticos.
- En la bienvenida se veían rayas verticales donde el fondo se funde con la escena.

## 1.1.0 — Ampliaciones (2026-12-25)

### Añadido
- Web publicada en GitHub Pages, que se actualiza sola con cada subida que supera las pruebas.
- Descargar un proyecto como archivo e importarlo en otro navegador. Importar siempre añade: nunca sustituye a otro proyecto.
- Fauna del suelo: colémbolos y cochinillas que se sueltan, crecen, se reparten, comen hongos y hojarasca y se extinguen con causa. Se ven en la escena, en las gráficas y en los diagnósticos.
- Ocho especies: hiedra, acederilla, lengua de ciervo y cárice; cactus de bola, cactus columnar, echeveria y haworthia. Las suculentas guardan agua, transpiran de noche y se pudren con el aire saturado.
- Tres biomas al crear un ecosistema (tropical, templado y árido), cada uno con su demostración y sus especies por delante en la biblioteca.
- La tapa se abre en la escena según la ventilación.
- Calibración: se anotan o importan lecturas de un terrario real y el modelo se ajusta a ellas. Enseña el error antes y después, y se puede retirar.
- Fotografía en PNG de 3840 px de lado largo, sin interfaz, desde el estudio o la observación.
- Descarga del historial en CSV, con las cifras de las gráficas y los sucesos de cada tramo.
- Compartir un terrario con un enlace: el diseño, el tamaño de las plantas y la fauna viajan dentro, sin servidor.
- Instalable y utilizable sin conexión tras la primera visita.
- Sonido ambiental sintetizado, apagado por defecto: pájaros, grillos, goteo, charca y cochinillas salen del estado del ecosistema.

### Cambiado
- Los proyectos pasan al formato 4. Los anteriores se convierten al abrirlos y conservan su ecosistema.
- La campana de la cúpula se abre subiendo recta sobre tres corchos, y la luna del rectangular se corre hacia atrás.

### Corregido
Hallado en la revisión independiente de esta versión:
- Una lectura con el año mal escrito dejaba el proyecto guardado sin poder abrirse. Los ya afectados se recuperan.
- Reiniciar una demostración o un terrario recibido por enlace perdía la fauna y el tamaño de las plantas del primer día.
- Dos lecturas del mismo minuto se completan en vez de borrarse una a otra.
- Los CSV con horas AM/PM, zona horaria, decimales entre comillas o columnas de temperatura del suelo se leían mal.
- El ajuste partía de un sustrato falso si se empezaba a medir días después, y apagaba el humidificador al comparar.
- Un ajuste calculado con otras lecturas u otra sala se podía aplicar, y el activo podía quedar oculto.
- Un enlace recibido con un diálogo abierto lo dejaba encima del terrario nuevo; renombrar otro proyecto cambiaba el que se ofrecía.
- La hiedra no se podía colocar sobre troncos ni piedras.
- El riego sonaba al volver a un terrario ya regado y no en riegos seguidos.
- Sin conexión, un cambio solo en la página no llegaba, y un fallo del servidor tapaba la copia guardada.
- Al arrastrar con el equipo cargado, el elemento se quedaba corto respecto al cursor.

## 1.0.0 — Bloque 6 (2026-12-24)

Primera versión completa: supera el recorrido de aceptación de veinte pasos.

### Añadido
- Pantallas pequeñas: los paneles pasan a ser hojas inferiores, de una en una, en móviles, tabletas en vertical y ventanas bajas.
- Riego en un punto: se elige el lugar con ratón, dedo o teclado, se ve la humedad de la zona y caen gotas.
- Uso completo con teclado, incluida la cámara, y auditoría automática WCAG 2.2 AA.
- Sombra de contacto del suelo junto a rocas, maderas y plantas.
- `npm run test:e2e:firefox` y `scripts/performance.mjs`.

### Cambiado
- Las texturas del suelo se calculan fuera del hilo principal: el bloqueo más largo de la carga baja de unos 1,2 s a unos 0,7 s.
- La base de la esfera recibe la luz que rebota en la mesa: sus capas se leen como en los demás recipientes.
- La miniatura del proyecto encuadra siempre el recipiente entero.

### Corregido
- Al cambiar el grosor de una capa se recompilaban los materiales del suelo en cada paso, con tirones.
- Sin WebGL el tiempo no avanzaba, aunque los controles parecían activos.
- El modo observación giraba aunque se hubiera pedido menos movimiento.
- El foco del teclado se perdía al eliminar, terminar una herramienta, reiniciar un proyecto o entrar en el estudio.

## 0.5.0 — Bloque 5 (2026-12-24)

### Añadido
- Tres modos por proyecto, que se eligen al crearlo y se cambian cuando se quiera.
  - Creativo: el tiempo se detiene, se elige la hora de la luz y el porte de cada planta, y se sustituyen las muertas.
  - Ecosistema: racha de días en equilibrio, con lo que la impide en cada momento.
  - Experimentación: humedad del sustrato, nutrientes y humedad del aire a voluntad.
- Proyecciones «¿Y si…?»: dejar de regar, regar con otra pauta o cambiar temperatura, luz o tapa, de 1 a 30 días. Compara el resultado con el de no cambiar nada: gráficas, muertes, problemas y sucesos previstos.

### Cambiado
- Los proyectos pasan a la versión 3. Los anteriores se abren en modo ecosistema sin perder nada.
- «Relativamente estable» exige ahora una salud del 70 %, igual que el equilibrio.

### Corregido
- Al quitar la planta que daba sombra se culpaba a la sala y se aconsejaba subir la luz.
- «Evolución» decía que faltaban datos durante la primera semana de un terrario empezado de cero.
- Frases mal construidas al describir el problema de una planta.

## 0.4.0 — Bloque 4 (2026-12-24)

### Añadido
- Diagnósticos con causa, gravedad, cifras del modelo e intervención. Llevan a la planta afectada, no se repiten y se retiran un día después de corregir la causa.
- Previsiones: el sustrato que se seca y los nutrientes que se agotan se avisan antes de que se noten.
- Estado general: salud, estabilidad y evolución.
- Historial: seis gráficas de 24 horas, 7 días o 30 días, con lectura simultánea, tabla de datos y registro de sucesos filtrable.
- Botón para abonar y aviso junto al riego cuando el suelo no admite más agua.

### Cambiado
- Los proyectos pasan a la versión 2. Los anteriores se abren sin perder nada; su historial empieza a llenarse al abrirlos.

### Corregido
- La humedad del sustrato se cortaba en el 100 % aunque el suelo estuviera encharcado.

## 0.3.0 — Bloque 3 (2026-12-24)

### Añadido
- Bienvenida: continuar, crear un ecosistema eligiendo recipiente o explorar la demostración.
- Proyectos guardados en el navegador: crear, abrir, duplicar, renombrar, eliminar y reiniciar, con miniatura y confirmación en lo irreversible.
- Guardado automático y manual (Ctrl+S), con indicador del resultado real.
- Formato versionado con validación y migraciones. Un archivo dañado se identifica y no afecta al resto.
- Aviso cuando otra pestaña cambia el mismo proyecto, con la opción de guardar una copia.
- Guía breve en el primer terrario y en la primera demostración.

### Cambiado
- Sin sustrato no se puede plantar, excavar ni modelar, y se explica por qué.

### Corregido
- Deshacer un cambio de recipiente, de capas o de charca devolvía más agua y nutrientes de los que había.
- Un elemento mal situado se podía sacar del recipiente con las flechas y dejaba el proyecto ilegible.
- Cancelar un giro o un cambio de tamaño a medias dejaba la cámara bloqueada.
- El tirador de tamaño reducía de golpe las plantas pequeñas.
- Cambiar el tamaño de una charca con poco sustrato hundía el terreno de alrededor.
- Se podían seleccionar elementos tapados por el terreno.
- El filtro por necesidades de las plantas ocultaba los musgos.
- Soltar un elemento sin moverlo gastaba un paso de deshacer.

## 0.2.0 — Bloque 2 (2026-12-24)

### Añadido
- Biblioteca con las siete categorías, miniaturas reales, búsqueda sin tildes y filtro por necesidades de las plantas.
- Colocación sobre el terreno con previsualización y explicación de por qué algo no cabe.
- Selección con clic, arrastre, tiradores para girar y escalar, y valores numéricos.
- Inspector: estado de la planta, tamaño real, giro, inclinación, altura y posición.
- Duplicar, eliminar, deshacer y rehacer. Atajos: Ctrl+Z, Ctrl+Mayús+Z, Ctrl+D, Supr, Esc, Intro y flechas.
- Editor de capas de sustrato, pincel para elevar y hundir el terreno, y cambio de recipiente.

### Corregido
- El recipiente rectangular aplanaba el relieve y no dejaba elevarlo.
- Un helecho de la demostración atravesaba el tronco.

## 0.1.0 — Bloque 1 (2026-12-24)

### Añadido
- Proyecto, arquitectura por capas y documentos de seguimiento.
- Motor ecológico: luz, temperatura, ciclo del agua cerrado, nutrientes, seis especies, competencia, descomposición, hongos y sucesos.
- Escena 3D: cuatro recipientes, terreno con estratos, agua, seis especies, rocas, madera, hongos, hojarasca, vaho y ciclo de día y noche.
- Reloj con pausa, 1×, 5×, 20×, 100× y avance de 1 o 7 días.
- Panel del ecosistema con mediciones, riego, ajustes ambientales y estado por especie.
- Modo observación, apariencia clara y oscura.

### Corregido durante la integración
- El reloj mostraba una hora antigua tras avanzar días.
- Primera carga de 12 s: ahora 3 s.
- Con cero horas de luz aparecía un destello a las 13:00.
- Hongos que nacían dentro de rocas o del agua.
- El musgo de piedras y troncos seguía verde en plena sequía.
- La cabecera no se leía de noche.
- El foco del teclado se perdía al entrar y salir del modo observación.
