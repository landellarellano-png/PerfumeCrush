# Arquitectura para publicar PerfumeCrush en Vercel (propuesta)

Estado: **pendiente de confirmación.** No hay web implementada. Lo que sí existe son
prototipos para medir: `ml/scripts/build_artifacts.py` (artefactos), `ml/bench/runtime_py.py` y
`ml/bench/runtime.mjs` (motores mínimos), y `ml/bench/bench_*.py|mjs` (mediciones).
Fecha de las mediciones y de la consulta de documentación: 2026-11-30.

---

## 0. Resumen en una página

- **Recomendación: opción A (100 % estática, puntuación en JS) para v1**, con el camino D
  abierto para el feedback de v2.
- **Por qué, con datos medidos:**
  - el motor JS reproduce **exactamente** el código Python en los **666 casos golden** vigentes
    (en el prototipo inicial: 900 de 900);
  - una consulta del cuestionario tarda **~5 ms**, con resultados enriquecidos (~3 ms en el prototipo);
  - la descarga inicial es de **~1.41 MB** con brotli (~1.36 MB en el prototipo);
  - no hay funciones serverless, ni arranque en frío, ni límites de invocaciones.
- **Riesgo principal:** dos implementaciones de la misma puntuación (Python y JS). Se controla
  con *golden tests* generados por Python que la web debe pasar al 100 % antes de cada despliegue.
- **Hay cuatro decisiones que son tuyas** (§10).

---

## 1. Qué necesita el runtime (contrato mínimo de datos)

Partí de lo que usan de verdad `ml/src/perfumecrush/cuestionario.py` y la búsqueda de parecidos
(modelo de Exp 3). Todo lo demás del dataset sobra en producción.

### 1.1 Arrays numéricos — `modelo.bin` (little-endian) + `manifest.json`

| Array | Tipo | Forma | Para qué |
|---|---|---|---|
| `ab_indptr`, `ab_indices`, `ab_data` | uint32, uint16, float32 | CSR, 181,587 valores (16.3 por perfume) | Vector final acordes+notas (1,195 dims) → similitud |
| `prototipos` | float32 | 13 × 1,195 | Vector de cada familia (centroide) |
| `acc_indptr`, `acc_indices`, `acc_strength` | uint32, uint8, uint8 | CSR, 88,609 valores | Fuerza 0–100 de cada acorde → filtro y penalización de rechazo |
| `frac_temporada` | float32 | 11,144 × 4 | Contexto: fracción de votos por temporada |
| `frac_momento` | float32 | 11,144 × 2 | Contexto: día / noche |
| `sillage_norm` | float32 | 11,144 | Contexto: intensidad |
| `calidad` | float32 | 11,144 | Término de calidad (rating bayesiano) |
| `genero` | uint8 | 11,144 | Filtro duro (0 female, 1 male, 2 unisex) |
| `coleccion` | uint32 | 11,144 | Máx. 2 por colección y exclusión de la colección del ancla |
| `nivel_popularidad` | uint8 | 11,144 | Secciones *Populares* / *Fuera del radar* |
| `marca_conocida` | uint8 | 11,144 | Etiqueta "Marca conocida, pocas reseñas" |
| `people` | uint32 | 11,144 | Mostrar nº de votos (y línea base de popularidad) |

`manifest.json` lleva además:
- **Vocabularios:** acordes, familias y columnas de cada familia, temporadas.
- **Constantes:** pesos, umbral de rechazo, objetivos de intensidad, máximo por colección, secciones.
- **Versión:** commit, sha256 del catálogo y del binario.
- **Atribución.**

### 1.2 Textos — `catalogo.json` (columnar)

Contiene `id`, `nombre`, `marca`, `año` y `colección` (texto). Sirve para mostrar resultados
y para el autocompletar. **No** incluye imágenes ni enlaces a imágenes de Fragrantica.

### 1.3 Lo que NO hace falta (por ahora)

- **`longevity` y `community_gender`** no los usa el modelo validado: el género se filtra con
  `gender` y la intensidad usa `sillage`. Solo entrarían si la interfaz quiere mostrarlos.
  Añadirlos a la puntuación sería un experimento nuevo.
- **Fuera del contrato:** notas por nombre (salvo para explicar resultados, ver §5), `similar`,
  histogramas, descripciones, imágenes y `price_value`.

---

## 2. Mediciones

> **Cifras vigentes (re-medidas el 2026-12-01, artefactos `93a43fd`, Node 26):**
>
> | Archivo | Sin comprimir | brotli 11 |
> |---|---|---|
> | `modelo.bin` | 2,038 KB | 1,291 KB |
> | `catalogo.json` | 475 KB | 114 KB |
> | `manifest.json` | 19 KB | 7 KB |
> | Total que descarga el navegador | 2,532 KB | 1,412 KB |
> | `golden.json` (no se sirve) | 5,383 KB | — |
>
> Tiempos medianos (p95): `cuestionario()` 5.1 ms (6.0), `parecidos()` 2.7 ms (3.1), `buscar()` 0.6 ms (1.3).
>
> Las tablas de abajo son las del **prototipo** (commit `64124dc`), conservadas como registro.

Máquina local: Windows 11, Intel 12 hilos, Python 3.12 + numpy 2.5, Node 26.
Reproducible con `python scripts/build_artifacts.py` (desde `ml/`), `python bench/bench_py.py`,
`node bench/bench_js.mjs` y `node bench/medir_tamanos.mjs`.

### 2.1 Tamaños

| Archivo | Sin comprimir | gzip -9 | brotli 11 |
|---|---|---|---|
| `modelo.bin` | 1,853 KB | 1,324 KB | 1,226 KB |
| `catalogo.json` | 621 KB | 164 KB | 137 KB |
| `manifest.json` | 3 KB | 1 KB | 1 KB |
| **Total que descarga el navegador (A)** | **2,477 KB** | **1,489 KB** | **~1,364 KB** |
| `golden.json` (solo tests, no se sirve) | 162 KB | 27 KB | 23 KB |

`modelo.bin` comprime poco porque son números float32. Se podría reducir (p. ej. float16)
pero cambiaría resultados: solo con golden tests en verde (§4).

**Tiempo de descarga** (cálculo con el tamaño brotli, no medido en red real):

| Conexión | Tiempo aprox. |
|---|---|
| 4G lento (1.6 Mbps) | ~7 s |
| 10 Mbps | ~1.1 s |
| 50 Mbps | ~0.2 s |

Mitigación: cargar primero `catalogo.json` (137 KB, autocompletar) y `modelo.bin` en
segundo plano mientras la persona escribe.

### 2.2 Tiempos de carga y consulta (mediana de 300 casos; p95 entre paréntesis)

| | Python (B / C) | JS en Node (A) |
|---|---|---|
| Importar numpy | 74 ms | — |
| Cargar artefactos | 1 ms | 12 ms |
| Primera consulta | 4 ms | 18 ms |
| Cuestionario, top 10 | **2.0 ms** (2.5) | **3.3 ms** (5.0) |
| Cuestionario, secciones | 2.1 ms (3.2) | 3.3 ms (3.8) |
| Parecidos a uno | 1.3 ms (1.3) | 2.6 ms (2.9) |
| Autocompletar (subcadena, 11k nombres) | — | 0.24 ms |
| **Proceso completo en frío** (arrancar + cargar + 1 consulta) | **~245 ms** (de ellos ~140 ms son el intérprete vacío) | **~90 ms** |

- **Qué no se pudo medir:** el arranque en frío real en Vercel o Lambda (exige desplegar).
  La documentación de Vercel consultada no da una cifra de arranque en frío (§3.1). El
  ~245 ms local es un mínimo; la plataforma añade su propia inicialización.
- **En el navegador** el motor JS corre en V8, igual que Node; en móviles modestos se puede
  esperar del orden de 2–5× más lento, es decir, decenas de ms (estimación, no medido).

### 2.3 Concordancia con el código Python de referencia (golden tests)

`build_artifacts.py` genera 600 casos con la salida del código de referencia
(`RecomendadorCuestionario` y el coseno de Exp 3):
- 300 perfiles simulados del cuestionario, en los 4 escenarios (con y sin ancla, con y sin ruido);
- 300 consultas de "parecidos a uno".

| Motor | Cuestionario top 10 | Secciones | Parecidos |
|---|---|---|---|
| Python sobre artefactos | **300/300** | **300/300** | **300/300** |
| JS sobre artefactos | **300/300** | **300/300** | **300/300** |

Esto ya incluye lo que más miedo daba: float32 frente a float64, la suma dispersa frente a la
densa y los filtros, la exclusión de la colección del ancla y el máximo por colección.

---

## 3. Comparación de opciones

### 3.1 Límites del plan gratuito (Hobby) de Vercel — verificados el 2026-11-30

| Límite | Valor | Fuente |
|---|---|---|
| Uso permitido | "only ... for your personal or non-commercial use" | [Terms of Service §4](https://vercel.com/legal/terms) |
| Invocaciones de funciones | 1,000,000 / mes | [Hobby plan](https://vercel.com/docs/plans/hobby) |
| CPU activa | 4 CPU-h / mes | [Hobby plan](https://vercel.com/docs/plans/hobby) |
| Memoria aprovisionada | 360 GB-h / mes | [Hobby plan](https://vercel.com/docs/plans/hobby) |
| Fast Data Transfer | 100 GB / mes | [Hobby plan](https://vercel.com/docs/plans/hobby) |
| Fast Origin Transfer | 10 GB / mes | [Hobby plan](https://vercel.com/docs/plans/hobby) |
| Peticiones CDN | 1,000,000 / mes | [Hobby plan](https://vercel.com/docs/plans/hobby) |
| Si se supera | se espera a que pasen 30 días (no se puede pagar extra en Hobby) | [Hobby plan](https://vercel.com/docs/plans/hobby), [Pricing](https://vercel.com/pricing) |
| Duración de función | 300 s (por defecto y máximo) | [Functions limitations](https://vercel.com/docs/functions/limitations) |
| Memoria de función | 2 GB / 1 vCPU | [Functions limitations](https://vercel.com/docs/functions/limitations) |
| Tamaño de función | 250 MB sin comprimir; **Python: 500 MB** | [Functions limitations](https://vercel.com/docs/functions/limitations), [Python runtime](https://vercel.com/docs/functions/runtimes/python) |
| Cuerpo de petición / respuesta | 4.5 MB | [Functions limitations](https://vercel.com/docs/functions/limitations) |
| Python | 3.12 (por defecto), 3.13, 3.14; dependencias por `pyproject.toml` / `uv.lock` / `requirements.txt` | [Python runtime](https://vercel.com/docs/functions/runtimes/python) |
| Subida de código fuente | 100 MB (Hobby); 15,000 archivos | [Limits](https://vercel.com/docs/limits) |
| Despliegues | 100 / día; build ≤ 45 min | [Limits](https://vercel.com/docs/limits) |

- **Uso no comercial:** encaja con la licencia NC de los datos. Es un portafolio personal.
- **Arranque en frío:** ninguna de las páginas consultadas da una cifra general.

**AWS** (para la opción C), verificado el 2026-11-30:

- **Lambda:** 1 M peticiones y 400,000 GB-s al mes en su free tier
  ([Lambda pricing](https://aws.amazon.com/lambda/pricing/)). Paquete de 50 MB zip y 250 MB sin
  comprimir ([Lambda quotas](https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html)).
- **API Gateway:** 1 M llamadas al mes **solo los 12 primeros meses y solo para clientes nuevos**
  ([API Gateway pricing](https://aws.amazon.com/api-gateway/pricing/)).
- **Cuentas nuevas desde julio de 2025:** "Free plan" con hasta 200 USD en créditos que
  **caduca a los 6 meses** ([AWS Free Tier](https://aws.amazon.com/free/),
  [Terms](https://aws.amazon.com/free/terms/)).
- **No pude confirmar** en esas páginas si el free tier de Lambda es "siempre gratis" en el
  modelo nuevo.
- **Alternativa a API Gateway:** las *function URLs* de Lambda
  ([docs](https://docs.aws.amazon.com/lambda/latest/dg/urls-configuration.html)); la página no
  indica su coste.

### 3.2 Tabla comparativa

| Criterio | **A) Estática + JS** | B) Estática + Python en Vercel | C) Vercel + AWS Lambda | D) A ahora, backend solo para feedback |
|---|---|---|---|---|
| Consulta medida | 3.3 ms en el navegador (sin red) | 2.0 ms + ida y vuelta de red | 2.0 ms + red | igual que A |
| Arranque en frío | **ninguno** (descarga única de ~1.36 MB) | ~245 ms local + plataforma (no medido) en cada instancia fría | igual que B, + API Gateway | ninguno para recomendar |
| Límites del plan | solo Fast Data Transfer: 100 GB ≈ **~75,000 primeras visitas/mes** (la caché del navegador abarata las siguientes) | 1 M invocaciones y 4 CPU-h al mes; holgado para portafolio | free tier incierto en cuentas nuevas (créditos 6 meses; API GW 12 meses) | A + lo que use el feedback |
| Riesgo de que Python y JS puntúen distinto | **existe**; medido hoy en 0/900 diferencias; se controla con golden tests en cada build | menor: mismo lenguaje, pero **no** reutiliza `cuestionario.py` tal cual (necesita pandas y el dataset de 47 MB) → hace falta un motor sobre artefactos igual | igual que B | igual que A |
| Reproducibilidad | `build_artifacts.py` → artefactos con hash + golden | igual | igual + empaquetado Lambda | igual que A |
| Licencia y atribución | el navegador descarga el conjunto derivado completo (vectores + nombres) → redistribución bajo CC BY-NC-SA con atribución visible | solo se exponen resultados; el conjunto vive en el servidor | igual que B | igual que A |
| Complejidad para ti (frontend básico) | **la más baja**: HTML + JS + archivos estáticos | media: API Python + frontend que la llama, CORS, errores de red | **alta**: dos plataformas, IAM, API Gateway, CORS, despliegue de numpy en Lambda | baja ahora; la complejidad del backend se pospone |
| Funciona sin conexión tras cargar | sí | no | no | sí (excepto feedback) |
| Valor de portafolio | alto si se cuenta bien: "modelo validado en Python, servido en el navegador con paridad verificada" | medio: API ML clásica | alto en "cloud", pero sobredimensionado para esta carga | **alto**: lo simple donde basta y backend solo donde hace falta (escribir feedback) |

### 3.3 Explicación en lenguaje simple

- **A** es como enviar la receta y los ingredientes a la cocina del visitante: el navegador
  descarga 1.4 MB una vez y calcula todo en milisegundos. No hay servidor que se duerma ni
  límite de llamadas. El riesgo es que la receta está escrita dos veces (Python y JS); por eso
  los golden tests comprueban que los dos platos salen idénticos.
- **B** cocina en un servidor de Vercel cada vez que alguien pregunta. La receta se escribe
  una sola vez en Python, pero cada servidor "despierta" con retraso y hay cuotas mensuales.
  Además, el código actual no se puede subir tal cual (carga pandas y el dataset entero), así
  que también habría que escribir un motor ligero.
- **C** es B, pero en otra nube. Para este volumen solo añade cuentas, permisos y facturas
  posibles; su free tier cambió en 2025 y ya no es claramente gratuito a largo plazo.
- **D** reconoce que recomendar no necesita servidor, pero **guardar** los "me gusta / no me
  gusta" sí (un navegador no puede escribir en una base de datos compartida). Ese backend
  pequeño se decide en v2.

---

## 4. Golden tests (si se porta a JS, que es la recomendación)

- **Qué son:** casos de entrada con el resultado exacto que da el código Python de referencia.
  La web solo se despliega si su motor JS reproduce el 100 %.
- **Cómo se generan:** `ml/scripts/build_artifacts.py` escribe `golden.json` a partir de
  `RecomendadorCuestionario` y del coseno de Exp 3. Hoy tiene 300 perfiles del cuestionario
  (4 escenarios) y 300 de parecidos, con el top 10 y las secciones.
- **Qué falta añadir en la fase 1:**
  - perfiles hechos a mano para los bordes: sin temporadas, "ambos" momentos, 3 familias
    rechazadas, ancla con colección grande (Sauvage), perfiles que dejan pocos candidatos y
    cada una de las 13 familias;
  - **casos de casi-empate:** perfiles donde la diferencia entre el puesto 10 y el 11 sea
    < 1e-6, para comprobar el desempate.
- **Regla de desempate:** el contrato fija "por índice de fila". El código de referencia hoy
  desempata según el orden de `argpartition`; no causó ninguna diferencia en 600 casos, pero
  propongo alinearlo (cambio de una línea en `top_con_tope_coleccion`) antes de la fase 1.
- **Cuándo corren:** `npm test` en local y antes de cada despliegue. El `manifest.json` y el
  `golden.json` llevan el mismo hash de versión: si el modelo cambia en Python, los golden se
  regeneran y la web debe volver a pasar.

---

## 5. Diseño de producto que se desprende de EXPERIMENTS.md

Los datos dicen tres cosas:
1. Con un perfume de referencia el sistema encuentra ~13 % de los parecidos y acierta alguno
   en ~45 % de los casos (Exp 5b y 7).
2. Sin referencia y con respuestas imprecisas **no supera a popularidad** (Exp 5b).
3. Los resultados son coherentes: respetan los rechazos al 100 % y ofrecen variedad.

La interfaz debe empujar hacia el caso 1 sin prometer más.

**Flujo propuesto**

1. **Primera pantalla: "¿Hay algún perfume que te encante?"** Autocompletar como acción
   principal (botón grande). Debajo, secundario: "No conozco ninguno → responder preguntas".
2. Con ancla: preguntas cortas opcionales (rechazos, temporada, intensidad) para afinar.
3. Sin ancla: el cuestionario completo, con este aviso visible antes de los resultados:
   > *"Sin un perfume de referencia estas sugerencias son orientativas: encajan con tus gustos
   > generales, pero aciertan menos. Si recuerdas uno que te guste, añádelo y mejorarán."*
4. **Resultados:**
   - las dos secciones, *Populares* y *Fuera del radar*, con la etiqueta "Marca conocida,
     pocas reseñas" donde aplique;
   - en cada perfume, el **porqué**: notas y acordes que comparte con tu referencia o tus
     familias ("Comparte: vainilla, haba tonka, ámbar"). Sale de los propios vectores;
   - si la temporada encaja, una etiqueta ("Votado para invierno").

**Mensajes que evitar**
- Porcentajes de "match" ("95 % compatible"): el coseno no es una probabilidad.
- "Te encantará", "idéntico a", "clon de".
- Cualquier cifra de acierto en la pantalla de resultados.

**Mensajes que sí**
- "Parecidos según notas y acordes descritos por la comunidad de Fragrantica."
- "Pruébalo antes de comprar."
- **Página "Cómo funciona":** método, métricas reales ("parecidos a uno" tal como lo sirve la web,
  con la regla de colecciones: ~0.48 de hit rate en desarrollo, Exp 7b; el 0.50 de prueba es del
  modelo sin esa regla; límites de
  §Límites del README) y atribución completa.

**Pie de página fijo:** atribución al dataset (Kaggle, ledecanteur) y a Fragrantica, licencia
CC BY-NC-SA 4.0, "proyecto no comercial, sin afiliación".

---

## 6. Evaluación humana pequeña (plan, sin implementar)

**Objetivo:** comprobar con personas lo que los perfiles simulados no pueden. Las preguntas son
si el top 5 interesa más que lo popular y si la referencia (ancla) ayuda de verdad.

**Participantes:** 10–20, con consentimiento verbal. Anónimos (código P01, P02…), sin nombres
ni emails.

**Procedimiento por persona** (~15 min)
1. Indica 1–2 perfumes que le encantan y responde el cuestionario.
2. Se generan tres listas de 5, **a ciegas**:
   - **S1:** modelo con ancla;
   - **S2:** modelo solo con el cuestionario;
   - **S3:** popularidad filtrada por género.
3. Se mezclan en una sola lista sin etiquetas, en orden aleatorio. Un perfume repetido se
   muestra una vez y cuenta para cada sistema que lo propuso.
4. Por cada perfume responde:
   - ¿Lo conoces? (no / de nombre / lo he olido);
   - si lo ha olido: ¿te gusta? (1–5);
   - para todos: ¿te interesaría probarlo? (1–5).

**Métricas** (descriptivas, n pequeño):
- **Interés medio por sistema** y % de perfumes con interés ≥ 4.
- **Comparaciones por persona** S1 − S3 y S1 − S2, con bootstrap sobre personas e IC 95 %.
  Con 10–20 personas solo se detectan diferencias grandes, y así se reportará.
- **Novedad:** % de perfumes que no conocía.
- **Acierto real:** % de "lo he olido y me gusta ≥ 4" entre los que ya conocía.

**Registro:** `ml/data/evaluacion_humana/respuestas.csv` (fuera de git, como todo `ml/data/`). Una
fila por persona × perfume:

```
participante, fecha, version_modelo (commit + sha256_modelo), ancla_ids, respuestas_cuestionario_json,
perfume_id, sistemas (S1|S2|S3, oculto al participante), posicion_mostrada,
conoce (no|nombre|olido), gusta_1a5 (vacío si no lo ha olido), interes_1a5, comentario
```

**Preregistro:** antes de empezar, añadir en EXPERIMENTS.md un "Exp 8" con las hipótesis
(S1 > S3 en interés; S1 > S2) y las métricas, igual que en los experimentos anteriores. Los
resultados se registran sin ajustar el modelo antes de terminar.

---

## 7. Diagrama

```mermaid
flowchart LR
    subgraph Local["Tu máquina (Python, fuente de verdad)"]
        K[(ml/data/crudo/perfumes.jsonl<br/>crudo Kaggle)] --> CC[ml/scripts/crear_catalogo.py]
        CC --> PF[(ml/data/perfumes_final.jsonl)]
        PF --> REF[ml/src/perfumecrush/<br/>cuestionario.py + evaluacion.py]
        REF --> BA[ml/scripts/build_artifacts.py]
        BA --> ART[(modelo.bin · manifest.json<br/>catalogo.json)]
        BA --> GOLD[(golden.json)]
    end

    subgraph Web["web/ (opción A)"]
        ART --> PUB[public/data/]
        MOT[src/motor.js] --> T{{npm test<br/>golden 100 %?}}
        GOLD --> T
        PUB --> T
    end

    T -- sí --> V[Vercel Hobby<br/>CDN estático]
    V --> NAV[Navegador:<br/>autocompletar + motor.js<br/>~5 ms por consulta]

    NAV -. v2: me gusta / no .-> FB[Endpoint de feedback<br/>Vercel Function o AWS Lambda]
    FB -.-> DB[(Almacén de feedback)]
```

---

## 8. Estructura de carpetas

Aplicada el 2026-11-30: `ml/` y `web/` separados.

```
PerfumeCrush/
├── ml/                        # Modelo de referencia en Python (fuente de verdad)
│   ├── src/perfumecrush/
│   ├── scripts/               # crear_catalogo, exp*, build_artifacts
│   ├── bench/                 # prototipos y mediciones de este documento
│   ├── docs/                  # diseño del cuestionario
│   ├── data/                  # crudo, catálogo, particiones, resultados (NO en git)
│   └── pyproject.toml, uv.lock
├── web/                       # raíz del proyecto en Vercel
│   ├── index.html             # inicio: "¿hay un perfume que te encante?"
│   ├── cuestionario.html
│   ├── como-funciona.html     # método, métricas, límites, atribución
│   ├── src/
│   │   ├── motor.js           # puntuación (de ml/bench/runtime.mjs)
│   │   ├── API.md
│   │   └── ui.js
│   ├── public/data/           # artefactos derivados (SÍ en git, decisión de CLAUDE.md)
│   ├── tests/                 # golden.json + tests de Node
│   └── package.json           # solo para `npm test`
├── ARCHITECTURE.md, EXPERIMENTS.md, README.md, LICENSE
```

---

## 9. Recomendación y riesgos

> **Despliegue (auditoría v1, H01/H02):**
> - Root Directory = `web` se fija en el panel de Vercel.
> - `web/vercel.json` fija `outputDirectory: "."`. Con el preset "Other" y una carpeta `public/`,
>   Vercel publicaría solo `public/`.


**Recomendación: A para v1; D para el feedback en v2.**

| Riesgo | Probabilidad | Mitigación |
|---|---|---|
| Python y JS divergen al cambiar el modelo | media | golden tests obligatorios antes de desplegar; hash de versión compartido |
| 1.41 MB lento en móvil con mala red (antes 8.1 s hasta poder escribir con 4G lenta; con la carga en dos fases de la auditoría, G6: 2.0 s, con los resultados a ~8.7 s) | media | autocompletar primero (137 KB); modelo en segundo plano; reducir con float16 solo si los golden siguen al 100 % |
| El conjunto derivado queda descargable por cualquiera | segura (es estático) | permitido por CC BY-NC-SA con atribución y misma licencia: nota de licencia en `manifest.json`, en el pie de página y en "Cómo funciona" |
| `data/` no está en git, pero Vercel suele construir desde git | segura | decisión 2 (§10) |
| Superar 100 GB/mes de transferencia | baja para un portafolio | caché larga en los artefactos (nombre con hash) |
| Que el texto prometa más de lo que el modelo da | media | mensajes de §5; ninguna cifra de "match" |

---

## 10. Decisiones que necesito de ti

1. **Opción de arquitectura:** A + D (recomendada), B o C.
2. **Cómo llegan los artefactos a Vercel**, dado que `data/` no está en git (regla de
   CLAUDE.md):
   - (a) generarlos en local y desplegar con la CLI de Vercel sin integración con git
     (hay que verificar qué archivos sube la CLI cuando hay `.gitignore`);
   - (b) versionar en git **solo los artefactos derivados** (~2.5 MB, sin datos crudos) en
     `web/public/data/`; requiere una excepción explícita a la regla de CLAUDE.md;
   - (c) alojarlos fuera y descargarlos en el build (más piezas).
3. **Herramientas de frontend:** HTML + JS sin herramientas de build (lo más simple) o Vite
   (servidor de desarrollo cómodo, un paso de build más).
4. **"Parecidos a uno" en la web:** el modelo evaluado en Exp 3 no limitaba por colección.
   CLAUDE.md pide máximo 2 por colección en el top final. ¿Se aplica también aquí? ¿Se excluye
   además la colección del propio perfume consultado, como hicimos con el ancla?

---

## 11. Plan por fases

**Estado (2026-11-30): Fase 1 completada.**
- `npm test` pasa al 100 % (8 tests, 666 casos golden con bordes y casi-empates).
- `build_artifacts.py` produce hashes idénticos en dos ejecuciones.
- Motor en `web/src/motor.js`, API en `web/src/API.md`. Regla de "parecidos a uno" medida en Exp 7b.

**Estado (2026-12-01): Fase 2 completada en local; NO desplegada** (pendiente de tu OK).
- Página "parecidos a uno" en `web/index.html` (autocompletar, top 10 con "porqué", otras
  versiones, atribución en el pie); textos en `web/src/formato.js` con tests (sin "%").
- Carga medida con `npm run start:lento` (10 Mbps simulados, emulando la cascada del navegador
  en Node): motor listo en ~1.26–1.28 s, por debajo del criterio de 2 s. La latencia de red
  no está modelada.
- Verificado en navegador (2026-12-01, Edge headless por CDP, tras G1–G6): emulación móvil
  375×812 y escritorio 1280, tema claro y oscuro; sin desbordamiento horizontal; flujo
  escribir → sugerencias ("8 sugerencias" anunciado) → elegir con teclado → foco en la
  referencia → "Ver parecidos a este" → "sin resultados" correcto; consola sin errores de la
  página (solo un 404 de `/favicon.ico`).
- Carga medida con la limitación de red del navegador (caché desactivada, mediana de 5):
  | Red | Buscador usable | Resultados de `?id=` |
  |---|---|---|
  | 10 Mbps, 40 ms | 0.51 s | 1.72 s |
  | 1.6 Mbps, 150 ms (4G lenta) | 1.60 s (antes de G6: 8.1 s) | 8.6 s |
- Falta: despliegue en Vercel (Root Directory = `web`) y comprobación en un móvil real.
- Tras G1–G6: notas en español en la UI (D3) y `modulepreload` + `preload` del catálogo:
  buscador usable en 0.34 s a 10 Mbps y 1.25 s en 4G lenta.

**Estado (2026-12-01): Fase 3 completada en local** (sin desplegar, como la Fase 2).
- `web/cuestionario.html` + `src/cuestionario.js`: ancla primero (precargada con
  `?ancla=id` desde "Afinar con unas preguntas"), 7 preguntas, secciones *Populares* y
  *Fuera del radar*, "porqué" sin cifras y aviso sin ancla de §5.
- Datos y reglas del formulario en `src/preguntas.js` (sin DOM); buscador y tarjetas
  compartidos en `src/componentes.js`.
- `npm test`: 31/31, golden al 100 %; los 10 perfiles de ejemplo están automatizados en
  `tests/preguntas.test.mjs`. Verificado en Edge (CDP) en móvil y escritorio, claro y
  oscuro: validación, límite de 3 familias, anclas, foco, áreas táctiles >= 44 px y
  consola sin errores.

**Estado (2026-12-01): Fase 4 completada en local.**
- `web/como-funciona.html` + `src/como-funciona.js`: pestañas "En pocas palabras" (público
  general: ejemplo real, cifras en "de cada 100", límites) y "Detalle técnico" (modelo,
  fórmula, tablas Exp 3 / 7b / 5b / 7, lo que no se replicó, licencia). Sin JS se ven las dos.
- Cada cifra lleva `data-exp`/`data-valor`; `tests/como-funciona.test.mjs` comprueba que está
  en su sección de EXPERIMENTS.md, que el número visible le corresponde y que el ejemplo
  (La Vie Est Belle → Queen of Life) es lo que da el motor. Enlazada desde el pie de todas las
  páginas y desde la nota de resultados. El README la menciona; el enlace público, al desplegar.
- Antes, ajustes del cuestionario: "porqué" con notas características sin ancla
  (`motor.notasCaracteristicas`) y "familias a evitar" plegada.
- `npm test`: 38/38. Verificado en Edge (CDP), móvil y escritorio, claro y oscuro.

| Fase | Qué | Terminado cuando |
|---|---|---|
| 0 | Este documento | Confirmas las 4 decisiones de §10 |
| 1 | Motor JS en `web/src/motor.js` + golden ampliados + desempate alineado en Python | `npm test` pasa el 100 % de golden (≥ 600 casos + bordes); `build_artifacts.py` reproduce los mismos hashes en dos ejecuciones |
| 2 | Página "parecidos a uno": autocompletar, top 10 con "porqué", pie de atribución | Desplegada en Vercel; funciona en móvil; carga en < 2 s a 10 Mbps (medido con las herramientas del navegador); atribución visible |
| 3 | Cuestionario: flujo ancla primero, secciones, etiquetas, aviso sin ancla | Golden siguen al 100 %; checklist manual de 10 perfiles de ejemplo; textos revisados contra §5 |
| 4 | Página "Cómo funciona" + README con enlace a la web | Métricas y límites coinciden con EXPERIMENTS.md |
| 5 | Evaluación humana (Exp 8) | Preregistro en EXPERIMENTS.md; 10–20 personas; resultados registrados con versión del modelo |
| 6 (v2) | Feedback me gusta / no (opción D) | Decidido el backend con límites verificados en ese momento; datos anónimos; sin afectar al modelo hasta un experimento propio |
