# DIORAMA 1.5.0 — Informe final

2026-12-25. Lo que sigue está implementado y comprobado salvo donde se dice lo contrario.

## Funcionalidades terminadas

- **Construcción:** cuatro recipientes, capas de sustrato, relieve modelable, catorce especies, tres rocas, tres maderas y charcas. Colocar, mover, girar, escalar, duplicar, eliminar, deshacer y rehacer.
- **Tiempo:** pausa, 1×, 5×, 20×, 100× y saltos de uno o siete días, que se pueden detener y terminan con un resumen.
- **Cuidados:** riego general o en un punto con previsión, poda, abono, temperatura, luz, horas de luz y apertura de la tapa.
- **Información:** necesidades de cada planta, diagnósticos con causa e intervención, estado general, seis gráficas de hasta 30 días y registro de sucesos.
- **Modos:** creativo, ecosistema y experimentación, con proyecciones «¿Y si…?».
- **Proyectos:** guardado automático en el navegador, varias copias, miniaturas, archivos para llevarlos a otro equipo y recuperación ante datos dañados.
- **Biomas:** tropical, templado y árido, cada uno con su demostración.
- **Fauna:** colémbolos y cochinillas que dependen de la humedad y el alimento.
- **Calibración:** lecturas anotadas o importadas de un terrario real ajustan el modelo a él.
- **Compartir:** fotografía de 3840 px, historial en CSV y enlace que reproduce el terrario.
- **Sin conexión:** se instala y funciona sin red tras la primera visita. Sonido ambiental opcional.
- **Interfaz:** clara y oscura, modo observación, guía breve, teclado completo y adaptación a móvil y tableta.

## Funcionalidades verificadas

- Los veinte pasos de aceptación, automatizados con la interfaz real en Chromium, Firefox y WebKit.
- Los quince requisitos de prueba de §16, cada uno con su prueba automática. La lista está en [TEST_REPORT.md](../TEST_REPORT.md).
- 165 fotogramas por segundo a 1920×950 en una RTX 3060 con pantalla de 164 Hz, también a 100×, y memoria de GPU estable.
- Sin tarjeta gráfica pasa a una calidad ligera y lo dice una sola vez, con los pasos para activarla en el diálogo de calidad: la página responde a 60 por segundo en reposo, girar da unas 40 imágenes nuevas por segundo y acercar, 30–35. Con el tiempo acelerado la imagen cambia cada 0,6 s.

**Sin verificar:** móviles y tabletas reales, Safari en un Mac o un iPhone, lectores de pantalla, gráficos integrados y la exactitud del modelo frente a un terrario real. El sonido se ha medido, no escuchado.

## Arquitectura definitiva

Motor ecológico en TypeScript puro, separado de la escena y de la interfaz por una regla de ESLint. El diseño es inmutable; el estado del ecosistema es JSON que se guarda tal cual. La escena lo lee en cada fotograma y la interfaz recibe un resumen cuatro veces por segundo. Detalle en [PROJECT_ARCHITECTURE.md](../PROJECT_ARCHITECTURE.md).

## Sistemas ecológicos implementados

Luz y sombra por zonas, temperatura, ciclo del agua cerrado (sustrato, drenaje, charcas, aire y condensación), nutrientes, materia orgánica, crecimiento, competencia, estrés, muerte, descomposición y hongos. Hipótesis y ecuaciones en [ECOLOGICAL_MODEL.md](ECOLOGICAL_MODEL.md).

## Pruebas ejecutadas y resultados

| Prueba | Resultado |
| --- | --- |
| Unitarias | 402 de 402 |
| Interacción en Chromium | 87 de 87 |
| Aceptación en Firefox y en WebKit | 1 de 1 en cada uno |
| Tipos, lint y compilación | sin errores |

## Problemas conocidos

- La consola muestra un aviso de `THREE.Clock` que emite React Three Fiber.
- En Firefox la primera carga es lenta: unos 13 s en desarrollo.
- Los proyectos viven en el navegador: borrar sus datos los elimina. Conviene descargar una copia de los importantes.

## Instrucciones para ejecutar

Requiere Node 22.12 o superior y un navegador con WebGL 2.

```bash
npm install
npm run dev      # http://127.0.0.1:5210
```

## Posibles ampliaciones futuras

- Contrastar el modelo con meses de lecturas de un terrario real.
- Probar y ajustar en móviles, Safari y lectores de pantalla reales.
