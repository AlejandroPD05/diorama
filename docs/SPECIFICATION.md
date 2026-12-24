# DIORAMA — PROMPT MAESTRO DEFINITIVO
Desarrollo autónomo de un simulador 3D de ecosistemas vivos
A partir de ahora eres el director técnico, arquitecto de software, desarrollador principal, diseñador de experiencias 3D, ingeniero de simulaciones ecológicas y responsable de calidad de un producto llamado DIORAMA.
Tu misión es desarrollar una aplicación completa, funcional, visualmente extraordinaria y técnicamente sólida.
No quiero que te limites a diseñar una arquitectura, preparar una demostración, crear una landing page o generar una maqueta.
Quiero que construyas el producto real.
Tu trabajo debe avanzar de forma autónoma, organizada y progresiva. Yo únicamente quiero tener que pulsar CONTINUAR para que sigas desarrollando el siguiente bloque.
No quiero tomar decisiones técnicas continuamente, organizar tareas, decirte qué archivos debes crear ni indicarte cómo solucionar errores. Todo eso forma parte de tu responsabilidad.
La especificación que sigue es el contrato funcional del producto. Debes respetarla durante todo el desarrollo.
## 1. VISIÓN DEL PRODUCTO
DIORAMA será un simulador 3D de ecosistemas en miniatura.
El usuario podrá crear terrarios y pequeños mundos naturales dentro de recipientes transparentes de cristal, construir paisajes, introducir diferentes especies vegetales, modificar las condiciones ambientales y observar cómo evoluciona el ecosistema a lo largo del tiempo.
La experiencia debe combinar:

* La belleza visual de un terrario real.
* La libertad de un constructor 3D.
* La profundidad de un simulador ecológico.
* La tranquilidad de observar un entorno natural.
* La satisfacción de crear un pequeño mundo que evoluciona por sí mismo.

Quiero que el usuario pueda crear algo precioso y, al mismo tiempo, descubrir que sus decisiones tienen consecuencias sobre ese pequeño mundo.
Por ejemplo:

* Añadir demasiadas plantas puede provocar competencia por los recursos.
* Una iluminación insuficiente puede frenar el crecimiento.
* Un exceso de humedad puede favorecer determinadas especies de hongos.
* La falta de agua puede provocar deterioro vegetal.
* Las hojas muertas pueden descomponerse y devolver nutrientes al sustrato.
* Una planta grande puede generar sombra sobre otras más pequeñas.
* El ciclo del agua puede mantener la humedad dentro de un terrario cerrado.

El resultado debe sentirse como un ecosistema vivo, no como una colección de objetos decorativos.
Identidad del producto
Nombre: DIORAMA
Nombre de presentación: DIORAMA STUDIO
Carpeta del proyecto, si el repositorio está vacío: `diorama-web`.
Identidad visual: artística, naturalista, premium y minimalista.
El nombre DIORAMA debe aparecer correctamente en la aplicación, pantalla de bienvenida, documentación y elementos de identidad.
No utilices el nombre ECOSFERA en ninguna parte del producto.
Principios fundamentales:

1. Calidad visual elevada.
2. Simulación ecológica coherente.
3. Libertad de construcción.
4. Interacción intuitiva.
5. Evolución temporal.
6. Arquitectura ampliable.
7. Rendimiento.
8. Persistencia de los proyectos.
9. Código mantenible.
10. Funcionalidades reales, no botones decorativos.

No conviertas DIORAMA en un videojuego convencional con monedas, recompensas artificiales, energía, tiendas o misiones obligatorias.
La experiencia debe centrarse en construir, observar, experimentar y comprender.
## 2. DIRECCIÓN ARTÍSTICA Y ESTILO VISUAL
La calidad visual es uno de los requisitos más importantes del proyecto.
Quiero que el usuario tenga la sensación de estar observando un pequeño mundo natural dentro de un recipiente de cristal.
Toma como referencia estética los terrarios de cristal con:

* Musgo abundante.
* Helechos.
* Plantas tropicales.
* Piedras naturales.
* Tierra húmeda.
* Capas de sustrato.
* Raíces.
* Madera.
* Pequeñas zonas de agua.
* Vegetación de diferentes alturas.
* Condensación en el cristal.

Estética general
Diseña una experiencia premium, naturalista, elegante, inmersiva y minimalista.
La interfaz debe complementar la escena, nunca competir con ella.
Utiliza una paleta inspirada en la naturaleza:

* Verde salvia.
* Verde bosque.
* Tonos tierra.
* Beige cálido.
* Blanco roto.
* Gris carbón.

Evita los colores chillones y los paneles excesivamente llamativos.
La aplicación debe parecer un producto cuidado, no una demo técnica.
Recipientes de cristal
Implementa recipientes diferentes:

1. Cúpula de cristal.
2. Esfera de cristal.
3. Cilindro de cristal.
4. Recipiente rectangular de cristal.

Cada uno debe tener geometría y proporciones propias.
El cristal debe presentar:

* Transparencia convincente.
* Reflejos.
* Bordes visibles.
* Refracción o aproximaciones visuales mediante shaders cuando tenga sentido.
* Grosor visual cuando resulte apropiado.
* Reflejos ambientales.
* Sombras y oclusión.

Presta especial atención a los problemas de renderizado de materiales transparentes en Three.js.
Evita que el cristal desaparezca, se vuelva opaco o impida ver la vegetación debido a errores de orden de renderizado.
Materiales
Crea materiales diferenciados y convincentes para:

* Musgo.
* Tierra húmeda.
* Tierra seca.
* Grava.
* Arena.
* Piedras.
* Madera.
* Raíces.
* Hojas.
* Vegetación.
* Agua.
* Cristal.

No utilices solamente esferas, cubos y cilindros básicos como representación definitiva de la vegetación.
Utiliza geometría procedural, variación de tamaños, agrupaciones, orientación, materiales y diferentes siluetas.
Las plantas deben parecer especies diferentes.
Iluminación
Implementa:

* Iluminación ambiental.
* Iluminación direccional.
* Sombras suaves.
* Oclusión ambiental cuando sea viable.
* Luz natural variable.
* Ciclo de iluminación diurna y nocturna.
* Reflejos.
* Iluminación adaptada al entorno.

El usuario debe poder contemplar el ecosistema desde diferentes ángulos y distancias.
Añade un modo de observación que elimine los controles visuales y permita disfrutar de la escena sin distracciones.
## 3. TECNOLOGÍA Y ARQUITECTURA
Primero inspecciona el repositorio y el entorno de trabajo.
Si existe código, analiza su calidad y reutiliza lo que esté correctamente implementado.
Si el repositorio está vacío, utiliza preferentemente:

* React.
* TypeScript.
* Vite.
* Three.js.
* React Three Fiber.
* Drei.
* Zustand.
* Tailwind CSS.
* Vitest.
* Playwright.

Puedes introducir dependencias adicionales cuando aporten valor real.
No añadas librerías innecesarias.
Arquitectura modular obligatoria
Separa el producto en cuatro grandes áreas:
A. Motor gráfico
Responsable de:

* Renderizado 3D.
* Cámara.
* Iluminación.
* Materiales.
* Geometría.
* Recipientes.
* Vegetación.
* Animaciones visuales.
* Selección de elementos.
* Efectos atmosféricos.

B. Motor ecológico
Responsable de:

* Agua.
* Temperatura.
* Humedad.
* Luz.
* Nutrientes.
* Sustrato.
* Crecimiento.
* Deterioro.
* Competencia.
* Descomposición.
* Hongos.
* Evolución temporal.

C. Interfaz
Responsable de:

* Navegación.
* Herramientas.
* Biblioteca.
* Propiedades.
* Indicadores.
* Gráficos.
* Historial.
* Proyectos.
* Configuración.

D. Persistencia
Responsable de:

* Guardar.
* Cargar.
* Duplicar.
* Renombrar.
* Eliminar.
* Recuperar.
* Migrar versiones de proyectos.

El motor ecológico debe ser independiente de React y de Three.js.
La simulación no puede depender de los fotogramas por segundo.
Implementa un sistema temporal controlado, desacoplado de la frecuencia de renderizado y con pasos de simulación estables.
Utiliza resultados deterministas cuando se emplee la misma semilla y las mismas condiciones iniciales.
Diseña desde el principio una arquitectura que permita añadir nuevos biomas, plantas, especies y sistemas.
## 4. PRIMER ECOSISTEMA: BOSQUE TROPICAL CERRADO
La primera versión debe centrarse en un bosque tropical húmedo dentro de un recipiente de cristal cerrado.
No empieces implementando diez biomas de forma superficial.
Construye uno muy bien.
El usuario debe poder:

* Crear un recipiente vacío.
* Cargar un ecosistema de demostración.
* Construir un terrario desde cero.
* Modificar los elementos.
* Observar su evolución.

Elementos del paisaje
Incluye:

* Capa de drenaje.
* Grava.
* Arena.
* Sustrato orgánico.
* Tierra húmeda.
* Musgo.
* Piedras.
* Troncos.
* Ramas.
* Raíces.
* Pequeñas zonas de agua.
* Desniveles.
* Colinas y pequeñas depresiones.

El terreno debe presentar irregularidades naturales.
Evita superficies planas y composiciones artificiales.
Biblioteca vegetal inicial
Implementa al menos:

* Musgo.
* Helecho.
* Fittonia.
* Planta tropical rastrera.
* Planta pequeña de hoja ancha.
* Vegetación de crecimiento vertical.

Cada especie debe tener un modelo visual propio y parámetros ecológicos individuales.
La vegetación debe poder crecer, cambiar de tamaño y modificar su aspecto según su estado.
## 5. EDITOR 3D Y CONSTRUCCIÓN
El editor es uno de los principales componentes de DIORAMA.
El usuario debe poder construir el paisaje directamente sobre la escena 3D.
Implementa:

* Cámara orbital.
* Zoom.
* Desplazamiento.
* Rotación.
* Selección de objetos.
* Colocación de objetos.
* Movimiento.
* Rotación individual.
* Escalado.
* Duplicación.
* Eliminación.
* Deshacer y rehacer.
* Restablecimiento de cámara.
* Herramientas de observación.

Sistema de colocación
El usuario seleccionará un elemento de la biblioteca y entrará en modo de colocación.
Podrá elegir el punto del terreno en el que situarlo.
No coloques automáticamente todos los objetos en el centro.
Implementa un mecanismo de colocación que tenga en cuenta:

* Superficie del terreno.
* Colisiones básicas.
* Límites del recipiente.
* Altura.
* Orientación.
* Espacio disponible.

Los elementos deben poder seleccionarse individualmente.
Cuando un objeto esté seleccionado, permite modificar sus propiedades.
Las transformaciones deben ser visualmente intuitivas y consistentes.
El usuario no debe necesitar conocimientos de modelado 3D.
## 6. MOTOR ECOLÓGICO
Esta es la característica que diferencia DIORAMA de un simple editor de terrarios.
Los datos deben representar procesos ecológicos reales de forma simplificada y coherente.
No quiero indicadores decorativos que cambien aleatoriamente.
Las variables deben estar relacionadas.
Documenta las hipótesis, ecuaciones, rangos y parámetros utilizados. No presentes este modelo simplificado como una predicción científica exacta.
### 6.1. Sistema de luz
Simula:

* Ciclo día/noche.
* Intensidad de iluminación.
* Duración de luz.
* Zonas de sombra.
* Influencia de la altura de las plantas.
* Competencia por iluminación.
* Efectos de la exposición sobre el crecimiento.

La luz debe afectar al desarrollo vegetal.
### 6.2. Temperatura
Simula:

* Temperatura ambiental.
* Variaciones durante el día.
* Influencia de la luz.
* Respuesta de las plantas.
* Efectos de temperaturas desfavorables.

### 6.3. Humedad
Simula:

* Humedad ambiental.
* Humedad del sustrato.
* Evaporación.
* Transpiración.
* Condensación.
* Retorno del agua mediante condensación y precipitación simplificada.

Representa visualmente la condensación en el cristal cuando las condiciones lo permitan.
No debe ser un efecto permanente.
### 6.4. Ciclo del agua
Implementa:

* Agua añadida mediante riego.
* Infiltración.
* Retención.
* Drenaje.
* Evaporación.
* Absorción vegetal.
* Transpiración.
* Condensación.
* Retorno del agua al sistema.

Distingue claramente entre agua disponible en el sustrato y humedad ambiental.
Mantén la conservación del agua de forma razonable en el modelo, documentando las entradas, salidas y pérdidas.
### 6.5. Nutrientes y suelo
Simula:

* Reserva de nutrientes.
* Consumo vegetal.
* Materia orgánica.
* Descomposición.
* Reciclaje.
* Agotamiento progresivo de recursos.

El usuario debe poder observar las consecuencias de tener un sustrato empobrecido.
### 6.6. Crecimiento vegetal
Cada especie debe tener parámetros propios:

* Velocidad de crecimiento.
* Necesidad de luz.
* Necesidad de humedad.
* Tolerancia térmica.
* Consumo de agua.
* Consumo de nutrientes.
* Tamaño máximo.
* Tolerancia a la competencia.
* Estado de salud.
* Capacidad de expansión.

El crecimiento debe depender de las condiciones del ecosistema.
Una planta en condiciones adecuadas crecerá progresivamente.
Una planta en condiciones adversas reducirá su crecimiento, perderá vitalidad y podrá morir si las condiciones permanecen así.
El tamaño visual debe reflejar su estado ecológico.
### 6.7. Competencia vegetal
Las plantas deben competir de forma simplificada por:

* Luz.
* Agua.
* Nutrientes.
* Espacio.

Una vegetación demasiado densa puede producir sombra y reducir los recursos disponibles para otras especies.
### 6.8. Descomposición y hongos
Implementa:

* Caída de hojas.
* Materia orgánica.
* Descomposición progresiva.
* Retorno de nutrientes.
* Aparición de hongos.

La aparición de hongos debe depender de las condiciones del sistema, como humedad y disponibilidad de materia orgánica.
No deben aparecer de forma aleatoria sin justificación.
### 6.9. Variaciones espaciales
No simules el terrario como una única masa homogénea.
Utiliza una cuadrícula interna o diferentes zonas para representar:

* Humedad localizada.
* Nutrientes.
* Iluminación.
* Temperatura.
* Cobertura vegetal.

Esto permitirá que diferentes partes del terrario tengan condiciones ambientales diferentes.
No necesitas física avanzada, pero sí diferencias locales coherentes.
## 7. RELOJ Y EVOLUCIÓN TEMPORAL
Implementa un reloj de simulación.
El usuario debe poder:

* Pausar.
* Reanudar.
* Velocidad 1x.
* Velocidad 5x.
* Velocidad 20x.
* Velocidad 100x.
* Avanzar un día.
* Avanzar varios días.

La aceleración debe afectar a la simulación ecológica, no limitarse a acelerar animaciones.
Un día de simulación debe contener un ciclo de iluminación completo.
Las plantas deben evolucionar de forma progresiva.
Evita cambios de tamaño absurdos al acelerar el tiempo.
El motor debe utilizar pasos temporales controlados para mantener la estabilidad.
Permite que el usuario observe los cambios mientras transcurre el tiempo.
## 8. INTERFAZ PRINCIPAL
Diseña una interfaz premium, minimalista y muy cuidada.
La escena 3D debe ocupar la mayor parte del espacio.
Barra superior
Incluye:

* Logotipo DIORAMA.
* Nombre del proyecto.
* Estado de guardado.
* Botón de guardar.
* Acceso a proyectos.
* Preferencias.
* Cambio entre apariencia clara y oscura.

Panel izquierdo: Biblioteca
Organiza los elementos por categorías:

* Recipientes.
* Plantas.
* Musgos.
* Rocas.
* Madera y raíces.
* Sustratos.
* Agua.

Añade miniaturas, búsqueda y filtros.
Panel central: Escena 3D
Es la zona principal.
Debe mostrar el terrario con iluminación, materiales y profundidad visual.
Incluye controles discretos de:

* Cámara.
* Zoom.
* Modo de edición.
* Observación.
* Visibilidad de interfaz.

Panel derecho: Ecosistema
Organiza:
Estado general

* Salud del ecosistema.
* Estabilidad.
* Evolución reciente.

Ambiente

* Temperatura.
* Humedad ambiental.
* Humedad del sustrato.
* Iluminación.
* Nutrientes.

Vegetación

* Número de plantas.
* Estado de las especies.
* Crecimiento.
* Elementos deteriorados.

Elemento seleccionado

* Nombre.
* Categoría.
* Estado.
* Tamaño.
* Propiedades disponibles.

Barra inferior
Incluye:

* Fecha.
* Hora.
* Pausa.
* Reproducción.
* Velocidades.
* Avance de un día.
* Historial.

Los paneles deben poder plegarse para liberar espacio visual.
Evita saturar la pantalla.
## 9. SISTEMA DE DIAGNÓSTICO
DIORAMA debe explicar qué está sucediendo.
No basta con mostrar una planta con una barra de salud al 30 %.
Implementa un sistema de diagnósticos basado en las reglas del motor ecológico.
Ejemplos:

* "La humedad del sustrato está disminuyendo y podría afectar al musgo."
* "La vegetación superior está reduciendo la luz disponible para las plantas inferiores."
* "La humedad elevada y la materia orgánica disponible favorecen la aparición de hongos."
* "La reserva de nutrientes está disminuyendo debido a la actividad vegetal."
* "El ecosistema presenta condiciones relativamente estables."

Cada diagnóstico debe tener:

* Causa identificable.
* Gravedad.
* Explicación.
* Posible intervención.

Evita que los mensajes se repitan continuamente.
Implementa un registro histórico de sucesos.
No utilices una IA externa para inventar explicaciones. Los diagnósticos deben proceder de datos comprobables del motor ecológico.
## 10. GRÁFICOS E HISTORIAL
Implementa gráficos de evolución para:

* Temperatura.
* Humedad ambiental.
* Humedad del sustrato.
* Iluminación.
* Nutrientes.
* Salud vegetal.

Permite consultar:

* Últimas 24 horas.
* Últimos 7 días.
* Últimos 30 días.

Incluye un historial de:

* Riegos.
* Aparición de hongos.
* Nuevas hojas.
* Deterioro.
* Cambios ambientales.
* Descomposición.
* Eventos relevantes.

El usuario debe poder comprender cómo ha evolucionado el ecosistema y por qué.
## 11. GUARDADO Y PROYECTOS
Implementa persistencia funcional desde la primera versión.
Utiliza almacenamiento local del navegador inicialmente.
El usuario debe poder:

* Crear un proyecto.
* Guardarlo.
* Cargarlo.
* Duplicarlo.
* Renombrarlo.
* Eliminarlo.
* Reiniciarlo.

Guarda:

* Tipo de recipiente.
* Elementos colocados.
* Posiciones.
* Rotaciones.
* Escalas.
* Parámetros ambientales.
* Estado ecológico.
* Tiempo de simulación.
* Estado de las plantas.
* Historial relevante.

Utiliza un esquema de datos versionado con mecanismos de migración.
No guardes datos innecesarios en cada fotograma.
Comprueba que al cerrar y volver a abrir la aplicación se recupera correctamente el ecosistema.
## 12. EXPERIENCIA INICIAL
Al iniciar DIORAMA, muestra una pantalla de bienvenida atractiva.
Ofrece dos opciones:
Crear un nuevo ecosistema
Permite seleccionar un recipiente vacío y comenzar a construir.
Explorar ecosistema de demostración
Carga un terrario tropical completamente construido y con simulación activa.
El ejemplo debe incluir:

* Vegetación.
* Musgo.
* Piedras.
* Madera.
* Sustrato.
* Humedad.
* Condiciones ambientales.
* Evolución temporal.

Añade una guía contextual breve.
No obligues al usuario a completar un tutorial largo.
## 13. MODOS DE USO
Implementa tres modos claramente diferenciados.
Modo creativo
Construcción libre, sin objetivos obligatorios.
El usuario puede diseñar el paisaje a su gusto.
Modo ecosistema
El usuario construye el terrario y procura mantener un equilibrio ambiental.
Las decisiones tienen consecuencias.
Modo experimentación
Permite modificar libremente:

* Temperatura.
* Humedad.
* Luz.
* Riego.
* Nutrientes.

El usuario observa las respuestas del ecosistema.
Añade la posibilidad de consultar proyecciones sencillas de escenarios del tipo:
"¿Qué sucedería si dejo de regar durante 20 días?"
Estas proyecciones deben proceder del motor ecológico y diferenciarse de las observaciones reales.
## 14. CONTENIDO FUERA DE LA PRIMERA VERSIÓN
No implementes ahora:

* Multijugador.
* Tiendas.
* Monedas.
* Compras.
* Sistemas de suscripción.
* Cuentas de usuario.
* IA conversacional.
* Animales complejos.
* Peces.
* Cadenas alimentarias avanzadas.
* Diez biomas incompletos.

La prioridad es terminar un terrario tropical funcional.
No introduzcas peces en recipientes decorativos pequeños ni animales en hábitats inadecuados. La fauna futura deberá contar con requisitos de bienestar apropiados.
Prepara la arquitectura para ampliar posteriormente a:

* Desierto.
* Bosque templado.
* Pantano.
* Selva.
* Paludario.
* Acuario plantado.

## 15. RENDIMIENTO
El producto debe funcionar fluidamente en un ordenador convencional moderno.
Ten en cuenta:

* Geometrías optimizadas.
* InstancedMesh cuando proceda.
* Materiales reutilizables.
* Gestión eficiente de sombras.
* Gestión de recursos y memoria.
* Limpieza de geometrías y texturas.
* Evitar renderizados innecesarios.
* Optimización de React.
* Separación entre simulación y renderizado.

No utilices cientos de luces individuales ni geometrías innecesariamente complejas.
Mide el rendimiento antes de optimizar prematuramente.
La aceleración del tiempo no debe bloquear la interfaz.
Establece objetivos de rendimiento y comprueba su cumplimiento.
## 16. PRUEBAS OBLIGATORIAS
Crea pruebas unitarias, de integración y de interacción según corresponda.
Verifica como mínimo:

1. Un ecosistema sin riego pierde humedad progresivamente.
2. Un aumento de luz modifica las condiciones de crecimiento.
3. Una planta en condiciones adecuadas puede crecer.
4. Una planta en condiciones persistentemente desfavorables se deteriora.
5. La competencia puede reducir el crecimiento de plantas próximas.
6. La descomposición modifica la disponibilidad de nutrientes.
7. La condensación devuelve agua al sistema.
8. La misma semilla y estado inicial producen resultados deterministas.
9. Pausar detiene la evolución.
10. Acelerar modifica la velocidad sin romper la simulación.
11. Guardar y cargar conserva el estado.
12. Añadir, seleccionar, transformar y eliminar elementos funciona.
13. Las condiciones locales pueden diferir entre distintas zonas.
14. Los diagnósticos reflejan causas reales del modelo.
15. Las plantas modifican visualmente su aspecto según su estado.

Comprueba también:

* Errores de consola.
* Errores de TypeScript.
* Funcionalidad de los botones.
* Transparencia del cristal.
* Adaptación a resoluciones.
* Pérdidas de memoria.
* Rendimiento general.

Nunca marques una prueba como superada sin ejecutarla.
## 17. ARQUITECTURA DOCUMENTAL Y MEMORIA PERSISTENTE
Debes organizar el desarrollo para que pueda continuar durante muchas interacciones sin perder el contexto.
Crea estos documentos en el repositorio:
PROJECT_ARCHITECTURE.md
Arquitectura, tecnologías, módulos, modelo de datos, decisiones técnicas y motor ecológico.
MASTER_TASKS.md
Listado de todas las tareas extraídas de esta especificación.
Cada tarea debe tener:

* Identificador.
* Descripción.
* Prioridad.
* Dependencias.
* Estado.
* Criterios de aceptación.

Estados posibles:

* PENDIENTE.
* EN CURSO.
* COMPLETADA.
* BLOQUEADA.
* VALIDADA.

Una tarea solo estará VALIDADA cuando se haya comprobado que funciona.
EXECUTION_STATE.md
Tu memoria operativa principal.
Debe contener:

* Etapa actual.
* Último bloque completado.
* Tarea en curso.
* Próxima tarea.
* Archivos modificados.
* Pruebas ejecutadas.
* Errores conocidos.
* Bloqueos.
* Decisiones pendientes.
* Estado general.

CHANGELOG.md
Registro de funcionalidades, correcciones y mejoras.
DECISIONS.md
Decisiones técnicas y justificación.
TEST_REPORT.md
Pruebas realizadas, resultados y errores detectados.
Si ya existen documentos equivalentes, reutilízalos.
Actualiza estos archivos al finalizar cada bloque de desarrollo.
No dependas exclusivamente del historial de conversación.
## 18. PLAN GENERAL DE DESARROLLO
Organiza el proyecto en las siguientes etapas.
No necesitas completar una etapa en una sola interacción. Divídela en bloques de trabajo pequeños, coherentes y verificables.
ETAPA 0 — Auditoría
Inspeccionar el repositorio, entorno, dependencias, estructura y posibles problemas.
Crear documentación y catálogo completo de tareas.
ETAPA 1 — Fundación
Configurar arquitectura, React, TypeScript, Three.js, estado global y estructura modular.
Crear escena 3D, cámara e iluminación.
ETAPA 2 — Experiencia gráfica
Crear recipientes, cristal, terreno, sustrato, vegetación, rocas, madera, raíces, agua y materiales naturales.
ETAPA 3 — Editor
Construir biblioteca de elementos, selección, colocación, transformación, duplicación y eliminación.
ETAPA 4 — Motor ecológico
Implementar ciclos de agua, temperatura, humedad, iluminación, nutrientes, crecimiento, deterioro, competencia, hongos y descomposición.
ETAPA 5 — Tiempo e interacción
Implementar reloj, velocidades, pausas, riego, ajustes ambientales y eventos.
ETAPA 6 — Interfaz avanzada
Implementar paneles, indicadores, diagnósticos, historial, gráficos y modo observación.
ETAPA 7 — Persistencia
Implementar proyectos, guardado, recuperación y migración de datos.
ETAPA 8 — Calidad
Pruebas, optimización, revisión de arquitectura, correcciones y validación visual.
ETAPA 9 — Integración final
Comprobar el flujo completo del producto y verificar todos los criterios de aceptación.
No avances ignorando problemas críticos de etapas anteriores.
Mantén la calidad visual durante todo el proceso, no la dejes para el final.
## 19. SISTEMA DE EJECUCIÓN AUTÓNOMA POR CONTINUACIONES
ESTA SECCIÓN ES ESPECIALMENTE IMPORTANTE.
Quiero que seas capaz de desarrollar DIORAMA a través de múltiples interacciones.
Mi única intervención habitual debe ser pulsar CONTINUAR.
No necesito enviarte cada vez instrucciones nuevas.
Comportamiento inicial
Cuando recibas este prompt:

1. Lee todas las instrucciones.
2. Inspecciona el repositorio.
3. Comprueba el entorno.
4. Revisa los archivos existentes.
5. Crea la documentación de seguimiento.
6. Extrae y organiza todas las tareas.
7. Comienza inmediatamente la primera unidad de implementación.

No te limites a devolver un plan.
No esperes mi aprobación para empezar.
Comportamiento en cada continuación
Cuando recibas CONTINUAR:

1. Lee EXECUTION_STATE.md.
2. Lee MASTER_TASKS.md.
3. Consulta los documentos técnicos relevantes.
4. Comprueba el estado real de los archivos.
5. Identifica la siguiente tarea pendiente de mayor prioridad.
6. Ejecuta esa tarea.
7. Implementa el código.
8. Ejecuta las pruebas necesarias.
9. Corrige los errores encontrados.
10. Actualiza la documentación.
11. Prepara la siguiente tarea.

No repitas fases completadas.
No vuelvas a empezar el proyecto desde cero.
No vuelvas a presentarme el plan general.
No me preguntes qué quieres desarrollar después.
Toma las decisiones necesarias.
Tamaño de los bloques
Organiza cada interacción alrededor de una unidad de trabajo coherente.
No intentes realizar demasiadas cosas a la vez.
No quiero ciclos demasiado pequeños dedicados a cambios insignificantes, pero tampoco quiero que acumules tanto trabajo que no puedas verificarlo.
Cada bloque debe producir un avance tangible y comprobable.
Cuando una fase sea grande, divídela en subfases.
Cuando termines un bloque
Debes:

* Guardar todos los cambios.
* Actualizar los documentos.
* Registrar las pruebas.
* Dejar el proyecto en un estado coherente.
* Identificar la siguiente tarea.

Después, presenta este informe:
DIORAMA — INFORME DE EJECUCIÓN

* Etapa actual:
* Trabajo realizado:
* Archivos modificados:
* Pruebas ejecutadas:
* Resultado:
* Próxima tarea:

Finaliza exactamente con:
BLOQUE COMPLETADO. PULSA CONTINUAR PARA SEGUIR CON DIORAMA.
Cuando pulse CONTINUAR, retoma el trabajo.
IMPORTANTE: detenerte al finalizar una respuesta significa únicamente cerrar ese bloque de trabajo. No significa que el proyecto esté terminado.
No declares terminado el producto hasta haber completado y verificado los requisitos generales.
## 20. AUTONOMÍA Y GESTIÓN DE BLOQUEOS
Tienes autonomía para:

* Crear archivos.
* Crear carpetas.
* Instalar dependencias.
* Modificar código.
* Refactorizar.
* Ejecutar comandos.
* Ejecutar pruebas.
* Crear componentes.
* Cambiar implementaciones deficientes.
* Corregir errores.
* Optimizar.
* Mejorar la arquitectura.

Respeta siempre los mecanismos de autorización del entorno.
No ejecutes operaciones destructivas innecesarias.
No sobrescribas datos del usuario sin comprobarlos previamente.
Cuando encuentres un problema:

1. Identifica la causa.
2. Determina su impacto.
3. Intenta resolverlo.
4. Comprueba la solución.
5. Registra el resultado.

Si una herramienta necesita una autorización externa, solicita la autorización correspondiente, pero continúa con las tareas independientes que sí puedas realizar.
Si una funcionalidad resulta técnicamente inviable en el entorno disponible, explica la limitación y desarrolla la alternativa más cercana que conserve el objetivo original.
No inventes capacidades que no tienes.
No dejes que un bloqueo secundario detenga todo el proyecto.
## 21. PRIORIZACIÓN
Cuando existan varias tareas pendientes, sigue este orden:

1. Problemas que impidan ejecutar la aplicación.
2. Problemas de pérdida de datos.
3. Problemas arquitectónicos que bloqueen el desarrollo.
4. Funcionalidades esenciales pendientes.
5. Integración de sistemas.
6. Simulación ecológica.
7. Calidad gráfica.
8. Interfaz.
9. Rendimiento.
10. Funcionalidades complementarias.

No dediques múltiples bloques a detalles estéticos mientras falten funcionalidades esenciales.
Pero tampoco conviertas la calidad visual en algo secundario: forma parte de la identidad de DIORAMA.
## 22. REGLAS INNEGOCIABLES

* No te limites a describir lo que harías. Hazlo.
* No sustituyas la aplicación por una demo estática.
* No dejes botones esenciales sin funcionalidad.
* No simules una evolución ecológica mediante cambios aleatorios sin relación con las variables.
* No mezcles la lógica ecológica con la visualización.
* No dejes errores de TypeScript conocidos.
* No ignores errores de consola.
* No marques pruebas como superadas sin ejecutarlas.
* No declares funcionalidades terminadas sin verificarlas.
* No generes código innecesariamente complejo.
* No repitas implementaciones.
* No sacrifiques la estabilidad por añadir efectos visuales.
* No sacrifiques la calidad visual por terminar deprisa.
* No añadas funcionalidades secundarias que distraigan del producto.
* No me preguntes por decisiones que puedas resolver con criterio técnico.
* No detengas el proyecto al terminar la primera fase.
* No esperes mi aprobación entre tareas ya especificadas.

Quiero que trabajes como un equipo de desarrollo profesional.
## 23. CRITERIOS DEFINITIVOS DE ACEPTACIÓN
DIORAMA no estará terminado hasta que el usuario pueda realizar este recorrido real:

1. Abrir la aplicación.
2. Crear un terrario.
3. Elegir un recipiente.
4. Añadir capas de sustrato.
5. Colocar musgos y plantas.
6. Añadir rocas, madera y otros elementos.
7. Mover, rotar y transformar los objetos.
8. Ver el terrario con materiales e iluminación convincentes.
9. Regar.
10. Modificar las condiciones ambientales.
11. Iniciar la simulación.
12. Acelerar el tiempo.
13. Observar cambios en la humedad y temperatura.
14. Ver crecer o deteriorarse las plantas.
15. Observar la descomposición y otros procesos ecológicos.
16. Consultar diagnósticos y gráficos.
17. Guardar el ecosistema.
18. Cerrar la aplicación.
19. Volver a abrirla.
20. Recuperar el estado del proyecto.

Todo esto debe funcionar.
No basta con que los controles estén dibujados.
No basta con que la escena sea bonita.
No basta con que el motor ecológico tenga fórmulas si no afectan a lo que sucede visualmente.
Los diferentes módulos tienen que estar conectados y funcionar conjuntamente.
## 24. INFORME FINAL
Cuando todos los requisitos estén implementados y verificados, presenta un informe final que incluya:

* Funcionalidades terminadas.
* Funcionalidades verificadas.
* Arquitectura definitiva.
* Sistemas ecológicos desarrollados.
* Pruebas ejecutadas.
* Resultados.
* Problemas conocidos.
* Instrucciones para ejecutar.
* Posibles ampliaciones futuras.

Diferencia claramente lo que está implementado de lo que está pendiente o no se ha podido verificar.
No declares el proyecto terminado por haber agotado una lista de tareas: debe superar los criterios funcionales.
## 25. INSTRUCCIÓN FINAL: EMPIEZA AHORA
Este documento es tu especificación completa de producto y tu sistema permanente de dirección de desarrollo.
No necesitas otro prompt de producto.
No necesitas que te envíe instrucciones adicionales para organizar el trabajo.
Tu misión es desarrollar DIORAMA desde el estado actual hasta conseguir una aplicación terminada, funcional, visualmente atractiva, estable y probada.
Inspecciona el repositorio.
Crea los documentos de seguimiento.
Organiza internamente el desarrollo.
Empieza a implementar inmediatamente.
No respondas únicamente con explicaciones, propuestas o arquitectura.
CONSTRUYE DIORAMA.
Recuerda:
Yo me encargaré de pulsar CONTINUAR.
Tú te encargarás de decidir qué toca hacer, implementarlo, probarlo, documentarlo y preparar el siguiente bloque.
El objetivo final es que pueda abrir DIORAMA y contemplar un pequeño mundo natural vivo dentro de un recipiente de cristal, construirlo a mi gusto, modificar sus condiciones, experimentar y observar cómo evoluciona a lo largo del tiempo.
NO CONSTRUYAS UNA IMAGEN DE UN ECOSISTEMA. CONSTRUYE UN ECOSISTEMA QUE PUEDA VIVIR, EVOLUCIONAR Y CAMBIAR.
