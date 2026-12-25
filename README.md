# DIORAMA STUDIO

Simulador 3D de ecosistemas en miniatura: un bosque o un desierto bajo cristal que crece, se seca, se empaña y se descompone según un modelo ecológico propio.

**[Abrir DIORAMA](https://alejandropd05.github.io/diorama/)**

Versión 1.5.0. Funciona sin conexión tras la primera visita y se puede instalar. Qué hace, qué se ha comprobado y qué no: [informe final](docs/FINAL_REPORT.md).

```bash
npm install
npm run dev        # http://127.0.0.1:5210
npm test           # pruebas unitarias
npm run test:e2e   # interacción; la primera vez: npx playwright install chromium firefox webkit
npm run test:e2e:firefox  # recorrido de aceptación en Firefox
npm run test:e2e:webkit   # y en WebKit, el motor de Safari
npm run lint
npm run build      # genera dist/; npm run preview lo sirve
npm run thumbnails # rehace las miniaturas de la biblioteca; requiere npm run dev en marcha
```

Requiere Node 22.12 o superior y un navegador con WebGL 2.

| Herramienta | Uso |
| --- | --- |
| `scripts/capture.mjs` | Capturas guionizadas con GPU real |
| `scripts/gpu-cost.mjs` | Coste de GPU por partes de la escena |
| `scripts/load-profile.mjs` | Perfil de la primera carga |
| `scripts/performance.mjs` | Fotogramas a 1× y 100×, avance de 30 días y memoria de GPU |
| `scripts/offline.mjs` | Comprueba la compilación con el servidor caído y sin conexión |
| `scripts/icons.mjs` | Rehace los iconos de la aplicación instalada |

Documentos: [arquitectura](PROJECT_ARCHITECTURE.md) · [modelo ecológico](docs/ECOLOGICAL_MODEL.md) · [decisiones](DECISIONS.md) · [pruebas](TEST_REPORT.md) · [estado](EXECUTION_STATE.md) · [especificación](docs/SPECIFICATION.md)
