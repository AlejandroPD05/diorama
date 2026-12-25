# DIORAMA — Decisiones técnicas

| # | Decisión | Motivo |
| --- | --- | --- |
| D1 | `diorama-web` es una carpeta con repositorio propio | La carpeta contenedora agrupa proyectos independientes y no es un repositorio |
| D2 | TypeScript 6.0 y no 7.1 | `typescript-eslint` 8 solo admite `<6.1`; sin él se pierde la frontera arquitectónica por lint |
| D3 | Three 0.187 y no 0.188 | `postprocessing` 6.39 declara `<0.188` |
| D4 | Tres capas puras (`core`, `domain`, `ecology`) sin React ni Three, impuesto por ESLint | §3: el motor debe ser independiente y comprobable en Node |
| D5 | Estado ecológico mutable en JSON plano, fuera de Zustand | Cambia hasta 20 veces por segundo; React solo recibe una instantánea a 4 Hz y la escena lo lee en `useFrame` |
| D6 | Paso fijo de 10 minutos simulados; la velocidad solo cambia el número de pasos | Mismo resultado a cualquier FPS y velocidad |
| D7 | A 1× un segundo real son 2 minutos simulados | Un día dura 12 min a 1×, 36 s a 20× y 7,2 s a 100× |
| D8 | El cálculo por fotograma tiene presupuesto; lo que no cabe se pospone | Avanzar días no congela la interfaz |
| D9 | El vidrio son láminas con mezcla y Fresnel, no `transmission` | `transmission` exige otra pasada de la escena y mezcla mal con hojas y vaho |
| D10 | Unidad espacial: 1 = 1 dm, luego 1 dm³ = 1 litro | El balance de agua se expresa directamente en litros |
| D11 | Tipografía Alegreya Sans y Alegreya cursiva | Humanista y legible; la cursiva se reserva a nombres científicos y del proyecto |
| D12 | GSAP para las transiciones de interfaz; sin Lenis ni React Bits | No hay página con scroll y los efectos decorativos competirían con la escena (§2) |
| D13 | Con la pestaña oculta la simulación se detiene | `requestAnimationFrame` se suspende; recuperar horas de golpe sorprendería al usuario |
| D14 | Los shaders se compilan en paralelo antes del primer dibujo (`Warmup`) | En frío, la primera imagen bajó de 12,0 s a 3,0 s en producción. No se usa `compileAsync` porque su promesa se quedó sin resolver en la prueba |
| D15 | La simulación arranca cuando ya hay imagen | El tiempo de carga no debe contar como tiempo del ecosistema |
| D16 | El musgo decorativo de piedras y troncos se reseca con la humedad media del sustrato | Seguía verde en un ecosistema muerto; contradecía la idea de sistema vivo |
| D17 | `postprocessing` instalado aunque aún no se usa | Reservado para la oclusión ambiental (E2-9). Retirado en D74 |
| D18 | Cambiar el ambiente no reconcilia el estado ecológico | No altera depósitos ni elementos; así arrastrar un control no cuesta fotogramas |
| D19 | Deshacer actúa sobre el diseño, no sobre el tiempo ni el ambiente | Recuperar una planta no debe rebobinar el ecosistema ni mover la calefacción. La planta vuelve con el tamaño y la salud que tenía |
| D20 | Las colisiones usan el macizo de cada pieza, no su copa | Las copas se entrecruzan en la naturaleza; de su competencia se ocupa el motor. Entre piedra, madera y orilla se admite apoyo parcial |
| D21 | Solo se arrastra lo ya seleccionado | El botón izquierdo también orbita: así girar la vista sobre las plantas nunca las mueve |
| D22 | Colocar una charca excava el terreno | Sin hueco el agua sería una película. Al moverla, encogerla o quitarla, el terreno recupera lo excavado (D79) |
| D23 | Miniaturas generadas de los modelos reales (`npm run thumbnails`) y guardadas en el repositorio | Representan lo que se coloca y no cuestan GPU al abrir |
| D24 | Cambiar de recipiente estira relieve y posiciones, y lo que choca se recoloca o se reduce | Conserva la composición; lo que no quepa se avisa y se recupera al deshacer |
| D25 | Proyectos en `localStorage`, uno por clave | Es síncrono: se puede guardar en el instante de cerrar la página, cosa que IndexedDB no garantiza. Un proyecto ocupa entre 90 y 135 kB según su historial; con 135 kB cabrían unos 35 (estimado a partir de la cuota medida) |
| D26 | Cada guardado comprueba la revisión del archivo | Con el mismo proyecto en dos pestañas, la segunda se detiene y ofrece guardar lo suyo como copia. Tampoco resucita un proyecto eliminado en otra pestaña |
| D27 | Si solo está dañado el estado ecológico, se conserva el terrario y la simulación empieza de nuevo | Lo construido vale más que la evolución; se avisa al abrir |
| D28 | Un archivo ilegible se lista y se puede eliminar, pero nunca se sobrescribe | La decisión es de quien lo creó |
| D29 | Autoguardado: un segundo tras editar, cada diez segundos si el tiempo avanza y al ocultar o cerrar | Guardar cuesta 0,7 ms y nunca ocurre por fotograma (§11) |
| D30 | Reiniciar devuelve el ecosistema al día 1 y conserva lo construido | Es lo que se quiere al repetir un experimento; para volver a la demostración original basta con abrir otra |
| D31 | Un ecosistema nuevo empieza en pausa y sin sustrato | El tiempo no debe correr sobre un recipiente vacío |
| D32 | La guía avanza con el estado real y no bloquea nada | Una línea cada vez, se omite con un clic y no vuelve |
| D33 | Deshacer resta el efecto de la edición sobre agua, nutrientes y hongos, en vez de restaurar una copia | Antes, cambiar de recipiente y deshacer fabricaba agua y nutrientes. Con la diferencia se puede deshacer aunque hayan pasado días, sin rebobinar el ecosistema. Completa D19 |
| D34 | Mientras dura un gesto, la charca excava desde el relieve inicial | Agrandarla y volver no deja huella |
| D35 | Un elemento que ya no cabe se puede corregir, pero no sacar del recipiente | Fuera de rango, el archivo guardado se rechazaría como dañado |
| D36 | El historial guarda una muestra por hora durante 30 días, sin la hora de cada una | Las muestras son contiguas y la última es la de la última hora en punto. Ocupa unos 26 kB por proyecto |
| D37 | Los diagnósticos forman parte de `EcoState` y se guardan | Necesitan memoria para no repetirse; así conservan su inicio al cerrar y abrir |
| D38 | Se diagnostican todos los factores de cada planta, no solo el dominante | Una planta encharcada ocultaba que además pasaba calor. El motor frena el crecimiento con todos |
| D39 | Un diagnóstico de planta sigue un día a la vista sin su causa, marcado como «Remitiendo» | La luz, el calor y el aire seco van y vienen a diario: sin esa espera, la falta de luz aparecía 36 veces en 60 días |
| D40 | En 30 días cada punto resume 24 h contadas desde ahora, no un día natural | El primer y el último día natural están a medias y dibujaban una caída falsa |
| D41 | Una sola lectura para las seis gráficas, en su cabecera, en lugar de etiquetas flotantes | Funciona igual con ratón, teclado y pantalla táctil, y no tapa las líneas |
| D42 | Las plantas muertas cuentan como salud cero mientras quedan restos | La media de las vivas subiría al morir las enfermas |
| D43 | El exceso de riego se avisa, pero no hay desagüe | Un recipiente cerrado no lo tiene: el agua sale abriendo la tapa o retirándola a mano (D80) |
| D44 | El modo es del proyecto y se puede cambiar en cualquier momento | Se diseña sin prisa, se vive y se experimenta con el mismo terrario |
| D45 | En el modo creativo el tiempo no corre y la luz la elige el usuario | Es la diferencia que permite construir sin objetivos: nada se seca. La hora elegida no afecta al ecosistema |
| D46 | En el modo creativo se elige el porte de las plantas, y se puede deshacer | Diseñar con ejemplares adultos exigía esperar semanas simuladas |
| D47 | El objetivo del modo ecosistema es una racha de equilibrio, sin puntos ni recompensas | Mide lo que pide §13 con los diagnósticos que ya existen y dice siempre qué lo impide |
| D48 | La humedad del aire se mantiene fija en vez de fijarse una vez | El aire se renueva en minutos: un valor puntual habría sido un control sin efecto |
| D49 | El humidificador se apaga al salir de la experimentación | Sería una ayuda invisible en el modo ecosistema |
| D50 | Cada proyección compara dos futuros, con el cambio y sin él | «Baja al 60 %» no dice nada si también bajaría sin hacer nada |
| D51 | Las proyecciones se calculan en hilos aparte, sobre una copia | No detienen la escena ni pueden alterar el original |
| D52 | Lo calculado usa un color propio, trazo discontinuo y la etiqueta «Proyección» | No debe confundirse con una medición, tampoco sin distinguir colores |
| D53 | Sin sitio para dos paneles, son hojas inferiores de una en una | Por debajo de 900 px de ancho o 560 de alto, y en vertical hasta 1200 px. Taparían el terrario |
| D54 | La cantidad del riego en un punto es distinta de la del riego general | 100 ml sobre siete centímetros encharcan las raíces: empieza en 20 ml |
| D55 | Sombra de contacto calculada en una textura del suelo, no oclusión en pantalla | No añade pasadas ni ensucia el cristal; se rehace solo cuando cambia algo |
| D56 | Texturas del suelo en un worker, con el cálculo en el hilo principal como reserva | Si el worker falla o tarda más de 10 s, la escena se monta igual |
| D57 | `@axe-core/playwright` como dependencia de desarrollo | Mide contraste, nombres y estructura en cada ejecución |
| D58 | Si el 3D falla, el ecosistema sigue avanzando | Diagnósticos, gráficas y proyectos no dependen de WebGL |
| D59 | En Firefox se prueba solo el recorrido de aceptación | Cubre las funciones esenciales en un minuto; el resto de la batería corre en Chromium |
| D60 | Un archivo importado entra siempre como proyecto nuevo | Reconocer «el mismo» proyecto obligaría a elegir qué versión se pierde |
| D61 | La fauna son poblaciones por celda, no agentes | Mismo resultado a cualquier velocidad y coste fijo. Los animales de la escena son una muestra |
| D62 | La fauna no se añade sola a los proyectos existentes | Cambiaría la evolución de terrarios ya guardados. Se suelta a mano |
| D63 | El bioma es un campo opcional del diseño; sin él, tropical | Los proyectos anteriores siguen siendo válidos sin otra migración |
| D64 | El bioma solo decide el arranque y el orden de la biblioteca | Nada impide un helecho en el desierto: el modelo ya enseña lo que pasa |
| D65 | Las suculentas alargan la turgencia en vez de guardar litros | Un depósito por planta obligaría a rehacer el balance de agua. El efecto visible es el mismo |
| D66 | La tapa se mueve con la ventilación | Una apertura del 100 % con la tapa dibujada cerrada contradecía al modelo |
| D67 | La calibración corrige cuatro factores, no los parámetros de cada planta | Con un termohigrómetro no se puede saber más. Una penalización suave deja como estaba lo que las lecturas no aclaran |
| D68 | Las lecturas y el ajuste forman parte del diseño | Se guardan, exportan y deshacen con lo demás, y el motor sigue siendo determinista |
| D69 | El enlace lleva el terrario comprimido tras la almohadilla | No hace falta servidor y el contenido no llega a los registros de nadie: el navegador no envía esa parte |
| D70 | El enlace no lleva historial ni lecturas | Ocuparía demasiado y son anotaciones personales. Se avisa al compartir; para llevarlo todo está el archivo |
| D71 | Un enlace se ofrece en la bienvenida, no se abre solo | Abrirlo crea un proyecto y puede haber otro sin guardar |
| D72 | Service worker propio con la lista exacta de cada compilación | Treinta líneas frente a una dependencia. La versión nueva espera a que se cierre la anterior: nunca se mezclan archivos |
| D73 | Sonido sintetizado con Web Audio, sin grabaciones | Nada que descargar ni licencias, y cada capa responde a una variable del modelo |
| D74 | Fuera las dependencias de posprocesado | No se usaban |
| D75 | La campana sube recta sobre tres corchos y la luna rectangular se corre hacia atrás | Inclinada, la pared de la campana cortaba el sustrato; corrida a un lado, la luna se salía de la pantalla en vertical |
| D76 | El proyecto guarda la fauna y los tamaños de su primer día (`start`, opcional) | Reiniciar una demostración la dejaba sin animales. En proyectos anteriores no se inventa: se avisa de que vuelven sin fauna |
| D77 | Una lectura o un ajuste ilegibles se descartan al abrir | Un año mal escrito dejaba sin abrir un terrario entero |
| D78 | El ajuste calculado caduca si cambian las lecturas, la sala o el terrario | Aplicarlo después de seguir su propio consejo corregía dos veces |
| D79 | Cada charca guarda lo que se excavó para ella, celda a celda (`dug`, opcional) | Una sola cifra no bastaba: el fondo recorta, las charcas se pisan y el pincel rellena, y al quitarla quedaba un montículo. Así el terreno vuelve a ser exactamente el que era. En proyectos anteriores se supone un vaso hasta la orilla |
| D80 | El agua que no cabe en el drenaje se retira a mano | Es lo que se hace en un terrario real, con una jeringa. Solo se saca lo que sobra, cuenta como pérdida en el balance y queda en el historial. Nada la retira solo |
| D81 | WebKit se prueba con el recorrido de aceptación, como Firefox | Es el motor de Safari, aunque no sustituye a un iPhone ni a un Mac: cambian la tarjeta y los gestos |
| D82 | La calidad ligera monta otra escena en vez de adaptar la que hay | El suavizado de bordes se fija al crear el lienzo, y así ninguna malla tiene que saber cambiar de detalle. Cuesta un par de segundos, una vez |
| D83 | En ligera la escena se dibuja a demanda: borrador al moverse, imagen definida al parar | Sin tarjeta gráfica una imagen completa cuesta un segundo y detiene toda la página. En reposo no hay nada nuevo que dibujar |
| D84 | Se avisa de la aceleración desactivada en vez de ocultarla con la calidad ligera | Es la causa y tiene arreglo en un minuto, pero una web no puede cambiar ese ajuste |
| D85 | El rendimiento se mide a la frecuencia de la pantalla y también sin tarjeta gráfica | Medir solo con la gráfica y a 60 Hz escondió el problema durante varias versiones |
| D86 | (Sustituida por D87) En ligera, al acercar o desplazar se mueve la imagen ya dibujada | Si la cámara no gira, la vista nueva es casi la anterior ampliada: recolocarla cuesta dos triángulos. Lo que está más cerca o más lejos del centro se desvía un poco hasta que la imagen se define, al parar |
| D87 | En ligera, lo que se mueve es la última imagen con su relieve | Con la profundidad guardada se puede mirar desde otra posición sin volver a dibujar el terrario: 25 ms en vez de 130. Lo que no se veía desde allí lo pone una segunda vista |
| D88 | Las imágenes se dibujan por trozos, con un presupuesto por fotograma que aprende del equipo | Una entera cuesta medio segundo y detiene la página |
| D89 | Doce vistas alrededor del terrario, preparadas con la cámara quieta | Ninguna queda a más de 15° de la cámara, y al girar no hay que dibujar nada nuevo. Ocupan 70–100 MB |
| D90 | El cristal va en vivo y la mesa, en una textura vista desde arriba | Los reflejos cambian a cada paso y el relieve no sirve para lo transparente. La mesa es lo más caro de la escena y casi nunca cambia. Al moverse pierde el brillo rasante en oscuro |
| D91 | Los reflejos se hornean por separado para suelo, sala y ventana, y se suman | Difuminar conserva las sumas: el resultado es el mismo (diferencia máxima, 0,004 sobre 5,4) y cambiar la luz cuesta 28 ms en vez de 750 |
| D92 | La fluidez se mide en imágenes nuevas del lienzo, no en fotogramas de la página | La página puede ir a 60 mientras el terrario cambia diez veces por segundo |
| D93 | Un avance de días se detiene ante la primera muerte o un problema grave nuevo, y deja el reloj en pausa | A 100× el tiempo seguiría corriendo mientras se lee el aviso. Al seguir, las muertes siguientes ya no lo detienen, salvo la última: habría una parada por planta |
| D94 | Lo ocurrido en un avance se apunta mientras corre | El registro guarda 400 sucesos y en un avance largo pierde los primeros |
| D95 | El resumen dice cuántas plantas tienen hojas nuevas y si han salido setas, no cuántas hojas ni setas | El motor anota como mucho una al día: el número sería falso |
| D96 | Durante un avance el reloj no acumula tiempo propio | Se avanza lo pedido y ni un paso más, también en un equipo rápido |
| D97 | Lo recién colocado se recuerda por su id y el puntero calla mientras sigue encima | Con solo ocultar el primer error, bastaba mover el ratón un píxel para que volviera |
| D98 | Un archivo con el ecosistema fuera de escala conserva el terrario y reinicia la simulación | Cada fallo cuesta lo mínimo |
| D99 | La falta de espacio se califica por la salud que cuesta, no por su tensión | Un terrario denso y sano perdía el equilibrio para siempre. No cambia cómo crecen las plantas |
| D100 | Podar es un cuidado, como regar: no rompe la racha de equilibrio, y toda la biomasa cortada pasa al suelo | Existe en un terrario real y conserva la materia. Cactus y suculentas no se podan: recortarlas las estropea |
| D101 | Replantar donde ha muerto algo es un cuidado y no rompe la racha | Añadir una planta desde la biblioteca tampoco la rompe, y deshacer no la devolvía |
| D102 | El formato de proyecto pasa a la versión 5 aunque no cambie de forma | La poda es un suceso nuevo: una versión anterior lo tomaría por un ecosistema dañado y lo reiniciaría. Así pide actualizar la página |
| D103 | Con la última muerte el reloj se detiene una vez | Ya no queda nada que esperar. No ocurre al abrir un terrario ya muerto ni después de reanudar |
| D104 | La causa de las muertes se lee del registro; si falta alguna, no se da el primer día, y si faltan todas, no se da causa | No inventar datos |
| D105 | La previsión del riego ejecuta el reparto real sobre una copia de los depósitos | Así no puede discrepar de lo que pasa después, tampoco con charcas o suelo saturado |
| D106 | Si las especies no comparten franja de humedad, el riego no propone dosis | La media de un helecho y un cactus no le sirve a ninguno |
| D107 | «Algo» y «muy» se separan a medio camino entre lo que pide la especie y lo que la mata | Un solo criterio en toda la aplicación, también antes de replantar |
| D108 | Los mandos de Observar se desvanecen aunque tengan el foco; cualquier tecla o toque los devuelve | Si el foco los retuviera, quien usa teclado nunca vería el terrario solo. El primer toque solo los devuelve: nadie debe pulsar algo que no ve |
| D109 | Matiza D84: que dibuja el procesador se dice una sola vez, en una línea neutra que se cierra para siempre | La calidad ligera ya se mueve con fluidez, y un aviso permanente en color de alerta hacía pensar que algo estaba roto |
| D110 | La luna y el sol se solapan en el alba y el ocaso | La luna se iba antes de que el sol diera luz, y el amanecer era más oscuro que la medianoche |
| D111 | Las menudencias del suelo dependen de la capa superior y del bioma | Un desierto cubierto de hojas anchas no era creíble. Es solo aspecto |
| D112 | Con el tiempo acelerado, en ligera se dibujan borradores que siguen al reloj y se deja de preparar la corona de vistas | Cada vista de alrededor sería de otra hora un segundo después. Al frenar llega la imagen definida |
| D113 | Una imagen quieta se funde con la siguiente en pasos de 66 ms | Un salto cada pocos segundos distraía, y fundir en cada fotograma quitaba sitio a la imagen que viene detrás |
| D114 | La última imagen quieta se dibuja a más resolución que la pantalla y se reduce al enseñarla | Las hojas finas se rompían en motas. Solo con el tiempo detenido o a 1×, y con un tope de siete millones de píxeles |
| D115 | Lo soltado sigue dibujado como guía hasta que sale en una imagen | Las guías van en vivo; el terrario tarda medio segundo. Sin esto, desaparecía y volvía |
| D116 | La miniatura de un proyecto se compone, en ligera, con las imágenes ya dibujadas | Dibujar el terrario otra vez detenía la página al abrir «Proyectos» |
| D117 | Al frenar, la imagen en curso se descarta y se cede un fotograma | Mientras se dibuja, la luz se detiene: sin ese fotograma, la imagen definida salía con la luz y las sombras de otra hora |
| D118 | Los bordes no se suavizan con la cámara en marcha | Se probó: girar bajaba de 38 a 27 imágenes por segundo |
