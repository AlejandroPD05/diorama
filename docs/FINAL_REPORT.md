# DIORAMA 1.0.0 — Informe final

2026-12-24. Lo que sigue está implementado y comprobado salvo donde se dice lo contrario.

## Funcionalidades terminadas

- **Construcción:** cuatro recipientes, capas de sustrato, relieve modelable, seis especies, tres rocas, tres maderas y charcas. Colocar, mover, girar, escalar, duplicar, eliminar, deshacer y rehacer.
- **Tiempo:** pausa, 1×, 5×, 20×, 100× y saltos de uno o siete días.
- **Cuidados:** riego general o en un punto, abono, temperatura, luz, horas de luz y apertura de la tapa.
- **Información:** diagnósticos con causa e intervención, estado general, seis gráficas de hasta 30 días y registro de sucesos.
- **Modos:** creativo, ecosistema y experimentación, con proyecciones «¿Y si…?».
- **Proyectos:** guardado automático en el navegador, varias copias, miniaturas y recuperación ante archivos dañados.
- **Interfaz:** clara y oscura, modo observación, guía breve, teclado completo y adaptación a móvil y tableta.

## Funcionalidades verificadas

- Los veinte pasos de aceptación, automatizados con la interfaz real en Chromium y en Firefox.
- Los quince requisitos de prueba de §16, cada uno con su prueba automática. La lista está en [TEST_REPORT.md](../TEST_REPORT.md).
- 60 fotogramas por segundo a 1440×900 en una RTX 3060, también a 100×, y memoria de GPU estable.

**Sin verificar:** móviles y tabletas reales, Safari, lectores de pantalla, gráficos integrados y la exactitud del modelo frente a un terrario real.

## Arquitectura definitiva

Motor ecológico en TypeScript puro, separado de la escena y de la interfaz por una regla de ESLint. El diseño es inmutable; el estado del ecosistema es JSON que se guarda tal cual. La escena lo lee en cada fotograma y la interfaz recibe un resumen cuatro veces por segundo. Detalle en [PROJECT_ARCHITECTURE.md](../PROJECT_ARCHITECTURE.md).

## Sistemas ecológicos implementados

Luz y sombra por zonas, temperatura, ciclo del agua cerrado (sustrato, drenaje, charcas, aire y condensación), nutrientes, materia orgánica, crecimiento, competencia, estrés, muerte, descomposición y hongos. Hipótesis y ecuaciones en [ECOLOGICAL_MODEL.md](ECOLOGICAL_MODEL.md).

## Pruebas ejecutadas y resultados

| Prueba | Resultado |
| --- | --- |
| Unitarias | 227 de 227 |
| Interacción en Chromium | 45 de 45 |
| Aceptación en Firefox | 1 de 1 |
| Tipos, lint y compilación | sin errores |

## Problemas conocidos

- La consola muestra un aviso de `THREE.Clock` que emite React Three Fiber.
- El agua sobrante solo sale abriendo la tapa: el recipiente no tiene desagüe.
- Al mover una charca queda su hueco en el terreno. Se rellena con el pincel de elevar.
- En Firefox la primera carga es lenta: unos 13 s en desarrollo.
- Los proyectos viven en el navegador: borrar sus datos los elimina. No hay exportación a archivo.

## Instrucciones para ejecutar

Requiere Node 22.12 o superior y un navegador con WebGL 2.

```bash
npm install
npm run dev      # http://127.0.0.1:5210
```

## Posibles ampliaciones futuras

- Exportar e importar proyectos como archivo.
- Más especies, y biomas como desierto o bosque templado.
- Fauna de suelo: colémbolos e isópodos.
- Calibrar el modelo con mediciones de un terrario real.
