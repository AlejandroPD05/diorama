# Modelo ecológico de DIORAMA

> **Es un modelo simplificado, no una predicción científica.** Las ecuaciones respetan leyes físicas básicas
> (conservación del agua, saturación del aire, balance de masa de la materia orgánica) y los parámetros son órdenes de
> magnitud plausibles ordenados entre sí. No están calibrados con medidas de terrarios ni de estas especies. Sirve para
> entender relaciones de causa y efecto, no para decidir cuándo regar una planta real.

Código: `src/ecology/`. Todas las constantes están en `src/ecology/params.ts`; las de cada especie, en
`src/domain/species.ts`. Este documento cita los valores vigentes; ante una discrepancia manda el código.

## 1. Hipótesis

- La planta del recipiente se divide en una rejilla de 16 × 16 celdas; solo se simulan las que caen dentro del cristal
  (160–208 según el recipiente). El sustrato de cada celda es un único depósito, sin perfil vertical.
- El aire interior está bien mezclado: una sola temperatura y una sola masa de vapor. La variación local de humedad y
  temperatura se calcula para la capa pegada al suelo.
- La luz llega desde arriba y es difusa; con fotoperiodo 0 no hay luz ninguna. No hay azimut solar ni manchas de sol móviles.
- La temperatura se impone (habitación + invernadero + inercias); el calor latente solo aparece como un enfriamiento
  empírico del suelo húmedo.
- El relieve se rellena con el material superior: una loma añade ese material y una hondonada lo quita.
- Las plantas no almacenan agua en el balance: la turgencia es un índice, no litros. En las suculentas, `waterStorage`
  alarga cuánto dura esa turgencia, sin añadir agua al balance.
- La fauna del suelo son poblaciones por celda, no individuos: los animales que se ven son una muestra de esa densidad.
- Rocas y maderas dan sombra con un bulto aproximado (disco con altura y opacidad), no con su malla real.
- Paso fijo de 10 minutos. La velocidad de reproducción cambia cuántos pasos se dan, nunca su tamaño.
- Mismo diseño, misma semilla y mismo estado ⇒ mismo resultado. Todo el azar sale de `state.rng`.

## 2. Unidades y rangos

| Magnitud | Unidad | Rango |
|---|---|---|
| Longitud | dm (1 unidad) | — |
| Agua | L (1 L = 1 dm³) | ≥ 0 |
| Saturación del suelo | agua / capacidad de campo | 0–1,3 (más de 1 = encharcado) |
| Humedad relativa | fracción | 0–1 |
| Presión de vapor | hPa | 0–e_s(T_aire) |
| Luz | relativa (1 ≈ ventana muy luminosa) | 0–1,5 |
| Nutrientes, materia orgánica | unidades arbitrarias por celda | ≥ 0; 3 unidades/dm² = suelo fértil |
| Hongos, salud, turgencia, tamaño, tensión | fracción | 0–1 |
| Tiempo | minutos simulados (tasas por día) | — |

## 3. Orden de un paso

1. Luz: sombras, cobertura y competencia; media móvil de 24 h.
2. Temperatura de aire, cristal y suelo.
3. Intercambio de vapor (suelo, hojas, zonas de agua, cristal, habitación).
4. Retorno del agua del cristal, zonas de agua, percolación, capilaridad y difusión lateral.
5. Plantas: turgencia, factores limitantes, salud, crecimiento, absorción y hojarasca.
6. Descomposición, hongos y fauna del suelo.
7. Sucesos.

## 4. Ecuaciones

`relajar(τ)` significa `x += (objetivo − x)·(1 − e^(−Δt/τ))`, exacta y estable para cualquier paso.

### Luz

- Exterior `L₀` según `daylight.ts`; dentro, `0,88·L₀`.
- Profundidad óptica de una copa: `k = −ln(1 − densidad)·tamaño·(0,4 + 0,6·salud)`.
- Luz de copa: `0,88·L₀·exp(−Σ k_j·solape_ij·h_ij)·Π(1 − sombra de objetos)`. `h_ij` pasa de 0 a 1 según lo que el
  vecino supere en altura a la planta (transición de 0,25 dm).
- Luz a ras de suelo: `0,88·L₀·exp(−Σ k_j·cobertura)·transmisión de rocas y maderas`.
- `lightAverage` es una media exponencial de 24 h **expresada como luz media de un día de 12 h** (media diaria × 2), para
  poder compararla directamente con los rangos «luz diurna media» de cada especie. Alargar el fotoperiodo la aumenta.

### Temperatura

- Habitación: `T_hab = media + oscilación·cos(2π(h − 15,5)/24)`.
- Aire: objetivo `T_hab + 3,2·L₀·(1 − ventilación)`, τ = 0,6 h.
- Cristal: objetivo `T_hab + 0,4·(T_aire − T_hab) + 2,2·L₀ − 1·noche`, τ = 0,5 h.
- Suelo: objetivo `T_aire + 3·luz_celda − 3,5·saturación·(1 − HR)`, τ = 4 h.

La inercia del suelo frente a la rapidez del cristal es lo que produce el ciclo de vaho: de noche el cristal cae por
debajo del punto de rocío; por la mañana se calienta antes que el suelo y se limpia.

### Vapor

Presión de saturación (Magnus): `e_s(T) = 6,112·exp(17,62·T/(243,12 + T))` hPa.
Masa de vapor: `V = 2,167·10⁻⁴·Volumen·e/(T + 273,15)` L.

El aire de estos recipientes guarda solo **0,15–0,25 g** de vapor y los flujos lo renuevan varias veces por paso, así que
un esquema explícito sería inestable. Cada flujo es `G_k·(e_k − e)` y se resuelve Euler implícito:

```
e = (C·e₀ + Σ G_k·e_k) / (C + Σ G_k)
```

Es una media ponderada: siempre positiva, sin oscilación y acotada por las fuentes con cualquier paso. Antes de resolver,
cada conductancia se recorta para que `G_k·e_k` no supere el agua disponible, de modo que ningún depósito queda en
negativo y se aplica exactamente lo resuelto. La parte que supere `e_s(T_aire)` se deposita en el cristal.

| Fuente | Conductancia | Presión `e_k` |
|---|---|---|
| Suelo | 0,0011 L/(dm²·día·hPa) × humedad superficial × abrigo de la cobertura × suelo expuesto | `e_s(T_celda)` |
| Planta | `waterUse·(tamaño·escala)²·estomas·turgencia/15 hPa`, repartida por raíces y frenada en suelo seco | media de aire y suelo |
| Zona de agua | 0,0013 L/(dm²·día·hPa) | `e_s(T_aire)` |
| Cristal | 0,0014 L/(dm²·día·hPa) | `e_s(T_cristal)` |
| Habitación | 0,015·ventilación L/(día·hPa) | 45 % de `e_s(T_hab)` |

Un flujo negativo es rocío y el agua se queda en ese mismo depósito. Los estomas van de 0,12 (noche) a 1 (luz ≥ 0,5).
La corriente de aire aumenta la conductancia de suelo y zonas de agua en `1 + 0,8·ventilación`. Al evaporarse, el cristal
usa del 30 % al 100 % de su conductancia según el vaho que tenga. Si no hay sustrato que retenga agua, el agua del fondo
evapora como una zona de agua.

La humedad local de una celda suma a la del aire hasta un 35 % de lo que falta para saturar (menos con ventilación y con
el suelo seco); es la que notan las plantas.

### Cristal

- Vaho visible: `condensation = 1 − exp(−película/0,00013 L·dm⁻²)`.
- Retorno por paso: 12 % de lo que exceda 0,00025 L/dm² más 0,4 % del total. El 72 % baja por la pared (peso `e^(−d/0,2 dm)`)
  y el 28 % gotea repartido. Lo que cae sobre una zona de agua va a ella.

### Suelo y drenaje

- Capacidad de campo de la celda: `Σ espesor·retención`, más o menos el relieve; una hondonada conserva al menos el 25 %.
  El riego entra hasta 1,3 veces la capacidad; el resto va al drenaje.
- Percolación: 12 % por paso del exceso sobre la capacidad, que se anula al llenarse el drenaje.
- Capilaridad: 35 %/día del déficit hasta saturación 0,7, limitada por el agua drenada.
- Reflujo: si el drenaje rebosa, el sustrato vuelve a subir hasta 1,3 (encharcamiento).
- Difusión lateral: proporcional a la diferencia de saturación más `0,2` por dm de desnivel.
- Zonas de agua: filtran o reciben según `0,85·llenado − saturación` del suelo contiguo y se reponen desde el drenaje.

| Material | Retención (L/dm³) | Drenaje (L/dm³) | Fertilidad (u/dm³) | Materia orgánica (u/dm³) |
|---|---|---|---|---|
| Grava | 0,04 | 0,35 | 0 | 0 |
| Arena | 0,15 | 0,10 | 0,3 | 0 |
| Orgánico | 0,55 | 0,02 | 11 | 4 |
| Tierra | 0,40 | 0,02 | 6 | 1,1 |

### Nutrientes

- Descomposición: `materia·0,022/día·f(humedad)·2^((T−22)/10)·(1 + 2,5·hongos + 0,7·colémbolos + 1,4·cochinillas)`, con
  la fauna medida como fracción de su densidad máxima; el 60 % se mineraliza, el resto sale como
  CO₂ o queda inerte.
- Absorción: `nutrientUse·(tamaño·escala)²·(0,3 + 0,7·crecimiento)`, como mucho el 2 % de la celda por paso.
- Respuesta: `0,15 + 0,85·1,08·N/(N + 0,08)`, con tope 1 y N relativo al suelo fértil. El 0,15 representa las reservas.
- Entradas de materia orgánica: hojarasca, plantas muertas y madera. Sin abono la reserva cae poco a poco.

### Plantas

- Cada rango de especie `[a, b, c, d]` da una respuesta 0 en `a`, 1 entre `b` y `c`, y 0 en `d`, con transición suave.
- Diez factores: poca luz, exceso de luz, sequía, encharcamiento, aire seco, aire saturado, frío, calor, nutrientes y
  competencia. El aire saturado solo daña a las especies que no lo toleran (las suculentas), y nunca baja la respuesta de
  0,15: se pudren en torno a un mes.
  La sequía promedia el suelo y la turgencia. La competencia descuenta un solape libre de 0,25 y se pondera por la
  tolerancia de la especie y por la semejanza de altura.
- `limiting` es el factor con peor respuesta y `stress = 1 − respuesta`; por debajo de 0,1 no se declara ninguno.
- Liebig suavizado: `R = mín·(0,55 + 0,45·media)`.
- Turgencia: sigue al agua disponible y al aire, con τ = 14 h al perder y 5 h al ganar. En las suculentas la pérdida se
  alarga entre 40 y 90 veces, y la sequía pesa por la turgencia que queda y no por el suelo.
- Las suculentas abren los estomas de noche (metabolismo CAM): transpiran con la luz apagada.
- Salud: sigue a `mín(1, −0,35 + 1,35·mín/0,65)` a 0,1/día (hasta el triple sin turgencia, ± 20 % por individuo). Con
  respuesta mínima inferior a ~0,17 el objetivo es negativo y la planta muere si la adversidad dura.
- Crecimiento: `dS/dt = growthRate·R·vitalidad·S·(1 − S)`, y pérdida de tejido de hasta 2 %/día con salud < 0,35.
- Expansión lateral en especies con `spreadRate > 0`, hasta 0,35 dm × escala.
- Muerte: el tamaño decae con τ = 6 días (≈ 5 % a los 18) y toda esa biomasa pasa al suelo.
- Poda (acción del usuario): una planta viva por encima de 0,4 de tamaño conserva el 65 % de su tamaño y el 35 % de su
  extensión lateral. La biomasa que pierde pasa entera a materia orgánica en su zona de raíces; el agua no cambia. No se
  podan los cactus ni las rosetas (`prunable: false`).

### Hongos

Idoneidad = producto de humedad (0,3→0,55 de saturación), materia orgánica (0,35→1,2 u/dm²), temperatura
(5–14–27–35 °C), sombra (luz 0,2→0,75) y ausencia de agua libre. La biomasa crece de forma logística a 0,5/día y muere a
0,16/día cuando no es idónea. Por encima de 0,5 puede fructificar (0,014 setas por celda y día), con un máximo de 24
setas y 2 por celda, nunca bajo una roca maciza ni dentro del agua; cada una vive 9–17 días o hasta que la biomasa baja de 0,35.

### Fauna del suelo

Colémbolos (*Folsomia candida*, hasta 120/dm²) y cochinillas enanas (*Trichorhina tomentosa*, hasta 7/dm²). Con
`confort` = producto de las respuestas a humedad del suelo, encharcamiento, humedad del aire, frío y calor, y `comida` =
hojarasca más, en parte, hongos:

```
dN/dt = N·(natalidad·confort·comida·(1 − N/máx) − daño·(1 − confort)² − hambre·(1 − comida)²)
```

- Se reparten entre celdas vecinas hacia donde están mejor, sin crear ni perder individuos; no entran en las charcas.
- Aceleran la descomposición y pastan los hongos (hasta 0,14/día los colémbolos y 0,02/día las cochinillas).
- Por debajo de un individuo la población se extingue, y el suceso guarda lo que más la frenaba.
- No cierran un ciclo de masa propio: su biomasa es despreciable frente a la hojarasca.

## 5. Balance de agua

Depósitos: suelo, vapor, cristal, drenaje y zonas de agua. Invariante comprobado en las pruebas (error relativo < 10⁻⁹):

```
total = ledger.input − ledger.lost
```

| Entradas (`input`) | Salidas (`lost`) |
|---|---|
| Agua inicial | Vapor que sale por ventilación |
| Riego | Zonas de agua eliminadas |
| Vapor que entra cuando la habitación está más húmeda | Agua del sustrato retirado |
| Zonas de agua nuevas (llegan llenas) | Aire expulsado al reducir el volumen |
| Sustrato añadido (llega al 50 % de su capacidad; en el árido, al 40 %) | Agua sobrante que se retira a mano del fondo |
| Aire que entra al ampliar el volumen | |

Al cambiar de recipiente, lo que contenían las celdas que quedan fuera se reparte entre las activas. Con ventilación 0 no
sale nada por sí solo: solo lo que retire el usuario.

## 6. Estado inicial

Suelo a la humedad del bioma (tropical 62 %, templado 66 %, árido 40 %) ± variación espacial, aire al 78 %, drenaje al 15 %, zonas de agua llenas, película leve en el cristal,
hora 08:00 y plantas al 40 % de su tamaño (las demostraciones usan entre 62 % y 70 %). El
bioma solo fija el arranque: ambiente, humedad del sustrato y especies recomendadas. No cambia ninguna ecuación.

## 7. Sucesos

Cada suceso nace de un cambio del modelo y lleva los valores que lo causaron (claves en `events.ts`). El registro guarda
los 400 últimos y, aunque sean más antiguos, el último aviso de cada magnitud ambiental, del que depende la histéresis.

| Tipo | Condición | Enfriamiento |
|---|---|---|
| `watering` | riego del usuario | se funden los de una misma hora |
| `fungi` | nace una seta | 1 día |
| `fauna` | se suelta, se asienta o se extingue una población | se funden las sueltas de una misma hora |
| `new-leaf` | el tamaño alcanza el de la hoja siguiente, con salud ≥ 0,5 | 1 día por planta |
| `deterioration` | la salud cae de 0,6 o de 0,3 | 4 días por planta |
| `death` | salud 0 | — |
| `pruning` | se poda una planta (uno por planta; deshacer la poda lo retira) | — |
| `decomposition` | 7 días tras la muerte y al quedar solo restos | una vez cada uno |
| `condensation` | el vaho visible supera 0,3 | 3 días |
| `adjustment` | magnitud fijada a mano | se funden las de una misma hora |
| `balance` | se alcanza una marca de equilibrio o se pierde una racha de tres días o más | — |
| `environment` | umbral de humedad, temperatura o suelo, y su vuelta a la normalidad; también el abonado | histéresis |

Para que un aviso ambiental sea sostenido y no un pico, se mide a la hora menos favorable: aire seco o calor a las 06:00,
aire saturado o frío a las 15:00.

## 8. Historial, estado general y diagnósticos

**Historial.** Una muestra por hora en punto de temperatura, humedad del aire, humedad del sustrato, luz en el suelo,
nutrientes y salud. Se conservan 30 días (721 muestras).

**Salud del ecosistema.** Media de la salud de todos los ejemplares; los muertos cuentan cero mientras su tamaño sea ≥ 0,05.

**Estabilidad.** Para cada magnitud se comparan las medias de las últimas 24 h y de las 24 h anteriores:

```
estabilidad = 1 − máx( |hoy − ayer| / escala )      acotada a 0–1
```

Escalas: temperatura 6 °C; humedad del aire 0,2; sustrato 0,12; nutrientes 0,12; salud 0,1. Son decisiones de diseño. La luz
no cuenta: es un ajuste del usuario. Usar medias de 24 h evita tomar el ciclo diario por inestabilidad. Exige dos días de datos.

**Evolución.** Salud actual menos la de hace 7 días (o la muestra más antigua, con un mínimo de un día). Por debajo de 2 puntos
se considera sin cambios.

**Diagnósticos.** Se revisan cada hora simulada y tras cada acción. Umbrales en `params.ts`.

| Tipo | Aparece | Desaparece |
|---|---|---|
| Uno por factor de planta | tensión del factor ≥ 0,3 en alguna planta | < 0,2 en todas durante un día |
| `soil-drying` | pierde ≥ 0,02 de saturación al día y en 7 días lo notará la especie más exigente | < 0,01 al día o más de 9 días |
| `nutrients-falling` | al ritmo de la última semana bajará de 0,25 en 45 días | más de 55 días |
| `waterlogged-base` | el agua libre supera el drenaje en 20 ml | lo supera en menos de 5 ml |
| `fungi-favourable` | hongos capaces de fructificar en el 10 % del suelo | menos del 5 % |
| `decomposing` | hay plantas muertas con restos visibles | no quedan |

Un salto forzado a mano no cuenta como tendencia: `soil-drying` y `nutrients-falling` esperan a tener muestras posteriores. La
falta o el exceso de luz se retiran en cuanto la luz de la sala y la sombra de ahora bastan, aunque la media de la planta tarde
un día en recuperarse.

Gravedad de un factor: grave con tensión ≥ 0,85 o salud < 0,3; importante con ≥ 0,55 o < 0,55; leve en otro caso. La salud
solo cuenta si ese factor es el dominante en la planta. La falta de espacio (`crowding`) se mide solo por la salud: su tensión
nunca pasa de `1 − crowdingTolerance`, un tope fijo de cada especie que en las más sensibles coincide con el umbral de
«importante» aunque la planta esté sana. Tras una poda, ese diagnóstico y el de sombra de otras plantas se retiran al momento si
su causa ya no está, sin esperar el día de margen. La falta de luz se atribuye a la sala si su luz media no
bastaría ni sin sombra; si no, a quien aporte más de la mitad de la sombra, plantas u objetos.

## 9. Equilibrio, condiciones forzadas y proyecciones

**Equilibrio.** Se cuenta una hora por cada hora en punto con alguna planta viva, salud del ecosistema ≥ 0,7 y ningún
diagnóstico importante o grave. Si falla algo, la cuenta vuelve a cero; se anota la causa si llevaba tres días o más. Se
registran los 7, 30, 90, 180 y 365 días. Podar y replantar donde ha muerto algo son cuidados,
como regar o abonar, y no lo tocan. Forzar una magnitud o el tamaño de una planta también lo reinicia, y no cuenta mientras haya humidificador.

**Condiciones forzadas (modo experimentación).**

- Humedad del sustrato (0–120 %): lleva la media al valor pedido sin igualar las zonas. Al secar por debajo del 100 % retira
  además el agua que inunda el drenaje. Todo se anota en el balance de agua.
- Nutrientes (0–150 %): al bajar se escalan; al subir se reparten por igual.
- Humedad del aire: un humidificador entra como un flujo más en el reparto de vapor, 100 veces más fuerte que la suma de los
  demás. Por eso un aire seco mantenido acelera la evaporación del suelo, y uno húmedo aporta agua que puede condensar.

**Proyecciones.** Se copia el estado y se avanza con el mismo `stepEcosystem`: si se cumple el plan, el resultado es idéntico al
real. Siempre se calculan dos futuros, con el cambio y sin él. «Todo sigue igual» mantiene las condiciones de ahora y la
costumbre de riego de las dos últimas semanas: la separación media entre riegos (o lo que se lleve sin regar, si ya es más) y la
cantidad media. Los riegos de una misma media jornada cuentan como uno, y tras un único riego se suponen siete días.
Plazo de 1 a 30 días.

## 10. Calibración con mediciones reales

`src/ecology/calibration.ts`. A partir de lecturas fechadas de temperatura, humedad del aire, humedad del sustrato y riegos, busca cuatro factores:

| Factor | Dónde actúa | Neutro | Rango |
| --- | --- | --- | --- |
| `warming` | Multiplica `GREENHOUSE_GAIN` y `SOIL_SUN_GAIN` | 1 | 0,2–5 |
| `evaporation` | Multiplica `SOIL_CONDUCTANCE` y la transpiración | 1 | 0,2–5 |
| `leakage` | Multiplica la apertura efectiva: `(apertura + 0,005) · f − 0,005` | 1 | 0,1–40 |
| `roomOffset` | Se suma a la temperatura de la sala | 0 °C | ±6 °C |

Una copia del ecosistema se lleva a la hora de la primera lectura y las recorre todas, riegos incluidos, con las condiciones actuales del terrario (también la humedad del aire, si se mantiene fija). Al llegar a la primera medición de cada magnitud se pone en el modelo ese valor: desde ahí se compara. El error de cada magnitud es la media cuadrática en unidades de 1 °C y 5 puntos de humedad; se suma una penalización de 0,03 por el cuadrado de lo que se aparta cada factor (en logaritmos). La búsqueda mueve los factores uno a uno, y evaporación y fugas también juntas, agrandando el paso si mejora y reduciéndolo si no. Es determinista y se hace en un hilo aparte.

Hacen falta seis mediciones que abarquen un día; se usan como mucho las tres últimas semanas. Si la mejora no llega al 3 %, o si el modelo ya fallaba menos de lo que aprecia un termohigrómetro (0,1 °C y medio punto de humedad), se dice y no se ofrece aplicarla. Evaporación y fugas son difíciles de separar sin lecturas del sustrato o con la tapa cerrada: el ajuste puede acertar en las gráficas repartiendo el efecto de otra forma. La primera medición de cada magnitud no cuenta en el error.

## 11. Límites conocidos

- Las proyecciones no prevén lo que hará el usuario fuera del plan: colocar plantas, abonar o cambiar otra condición.

- El aire de un recipiente cerrado y regado ronda el 90–100 % de humedad; es lo esperable, pero la lectura varía poco.
- En las especies tropicales y templadas el exceso de humedad solo reduce el crecimiento hasta un 15 % y no se notifica.
- Sin balance de energía: la evaporación no enfría el aire ni la condensación calienta el cristal.
- La ventilación fija la humedad de la habitación en 45 %; no hay clima exterior.
- Sin CO₂, pH, sales, plagas, enfermedades, floración ni reproducción.
- Los umbrales de respuesta de las especies son decisiones de diseño, no datos publicados.
- Los nutrientes no se difunden entre celdas: una planta puede agotar su zona de raíces junto a suelo todavía fértil.
- No hay desagüe ni volumen máximo de agua libre: lo que se riegue de más en un recipiente cerrado se acumula en el
  drenaje y solo sale por ventilación o retirándolo a mano.
- La resolución (~1,6–2,6 cm por celda) no distingue raíces ni microrrelieve.
- El determinismo está garantizado en un mismo motor de JavaScript; `Math.exp` y afines pueden diferir en el último bit
  entre motores.
