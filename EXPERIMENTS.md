# Registro de experimentos

Cada experimento: qué cambió, métricas, conclusión. Script: `scripts/evaluar_baselines.py`.

> **Nota de rutas (2026-11-30):** el código Python se movió a `ml/`. Las rutas `scripts/…`,
> `src/…` y `data/…` de este registro son relativas a `ml/`.

## Resumen

Síntesis del modelo, los resultados, la evaluación y los límites. El detalle de cada
experimento (predicción previa, resultados y conclusión) sigue en las secciones "Exp".

### Modelo

Cada perfume es un vector con dos bloques, cada uno normalizado y con el mismo peso:

- **Acordes** (70, p. ej. *woody*, *vanilla*): `strength/100 × IDF`.
- **Notas** (1,125, p. ej. bergamota, pachulí): `weight/100 × IDF`.

IDF da más peso a lo raro: compartir *tuberosa* dice más que compartir *amaderado*.
La similitud entre perfumes es el coseno entre sus vectores.

El cuestionario construye un vector de usuario en ese mismo espacio (cada familia se
representa por su "perfume típico" y se suman los perfumes ancla) y puntúa:

```
score = similitud + 0.3·contexto − 0.25·rechazo + 0.1·calidad
```

con filtros duros (género, acordes rechazados prominentes, la colección completa de cada
ancla) y como máximo 2 perfumes por colección.

### Resultados

#### "Parecidos a uno" — partición de prueba (1,051 perfumes, evaluada una sola vez)

| Modelo | hit rate@10 | recall@10 |
|---|---|---|
| Popularidad | 0.050 | 0.012 |
| also_liked (Fragrantica, señal colaborativa) | 0.486 | 0.135 |
| Acordes (coseno) | 0.419 | 0.139 |
| Acordes con IDF | 0.429 | 0.139 |
| **Acordes + notas (modelo final)** | **0.502** | **0.183** |

> **Importante:** estas cifras son del modelo **sin** la regla de colecciones. La web aplica
> la regla de CLAUDE.md: excluye la colección del perfume consultado, con máximo 2 por
> colección, y muestra esas versiones aparte. Con la regla, y sin contar como acierto las
> versiones de la propia línea, la cifra comparable es **~0.48 de hit rate y ~0.18 de
> recall**, medida en **desarrollo** y no en prueba (Exp 7b). Si se cuentan
> esas versiones como aciertos (verdad original), la regla baja el hit rate en desarrollo
> de 0.550 a 0.469, porque el 13.6 % de los parecidos son de la propia línea.

- **hit rate@10:** fracción de perfumes con al menos un "me recuerda a" en el top 10.
- **recall@10:** fracción de esos parecidos que aparecen en el top 10.
- Frente a solo acordes: **+7–8 pp de hit rate y +4.4 pp de recall** (bootstrap pareado,
  IC 95 % por encima de 0).
- Frente a *also_liked* de Fragrantica: empate en hit rate y **+4.8 pp de recall**, sin usar
  datos de comportamiento de usuarios, por lo que funciona también con perfumes nuevos.
- La mejora de las notas **no viene de encontrar versiones de la misma marca**: excluyendo
  la marca del perfume consultado, la ganancia es prácticamente igual (+9 pp de hit rate en
  desarrollo).

#### Cuestionario — perfiles simulados, partición de validación (736 perfumes)

Sin respuestas reales de usuarios, se simulan las que daría alguien a quien le encanta un
perfume objetivo, con y sin errores en las respuestas. Métrica principal: recall@10 de los
parecidos del objetivo (sin contar al propio objetivo), media de 4 escenarios.

| Sistema | recall@10 de parecidos | hit@10 |
|---|---|---|
| Popularidad | 0.013 | 0.063 |
| Solo similitud | 0.082 | 0.272 |
| **Cuestionario (pesos ajustados)** | **0.088** | **0.321** |

> Estas cifras (Exp 5b) se midieron **antes** de la regla del Exp 7, que excluye la colección
> del perfume ancla. Con esa regla activa, la cifra comparable con ancla es ~0.13 de recall
> de parecidos (Exp 7, ajuste, verdad reducida).

- Respeta sus reglas al 100 %: nunca recomienda un acorde rechazado prominente ni el
  género excluido (popularidad lo hace en el 27 % de sus recomendaciones).
- **Con un perfume ancla** el sistema encuentra ~13 % de los parecidos (excluyendo la
  colección del ancla); **solo con el cuestionario**, ~1–3 %.
- Mostrar dos secciones (*Populares* / *Fuera del radar*) cuesta 0.005 de recall frente
  a un único top 10, y la sección *Fuera del radar* encuentra casi tantos parecidos de su
  tercio de popularidad como *Populares* del suyo (0.089 vs 0.103).

### Cómo se evaluó

- **Verdad de campo:** votos "me recuerda a" de Fragrantica con más votos a favor que en
  contra, ≥ 20 votos y perfume dentro del catálogo. Se evalúan los perfumes con ≥ 3 parecidos
  (3,504 de 11,144).
- **Particiones fijas** (semilla 42): desarrollo 70 % / prueba 30 %. Todas las decisiones
  se tomaron en desarrollo; prueba se usó una sola vez con el código congelado en un commit
  previo. El cuestionario se ajustó en un 70 % de desarrollo y se validó una vez en el 30 %
  restante.
- **Bootstrap pareado** (1,000 remuestreos de perfumes) para decidir si una diferencia es real.
- Cada experimento registra su predicción previa, resultados y conclusión en
  este registro, incluidas las predicciones fallidas.

### Límites

- **El cuestionario solo se evaluó con perfiles simulados**, derivados de perfumes y no de
  personas. Mide coherencia, no satisfacción. Falta una prueba con usuarios reales.
- **Solo con el cuestionario y respuestas imprecisas, no supera a recomendar lo popular.**
  Las 13 familias son una descripción gruesa; un perfume ancla aporta mucho más.
- **Sesgo hacia lo popular en la evaluación:** el 56 % de los "me recuerda a" son perfumes
  del tercio más votado, así que las cifras valen sobre todo para perfumes conocidos.
- **El catálogo solo incluye perfumes con ≥ 500 votos** (≥ 200 si son de 2020 o después).
  *Fuera del radar* significa "menos votados dentro de los conocidos", no perfumería de nicho;
  incluye marcas masivas, que se señalan con la etiqueta "Marca conocida, pocas reseñas".
- **La mejora aislada de IDF no se replicó en prueba** (+0.7 pp de recall en desarrollo,
  0 en prueba). Se mantiene porque forma parte del modelo final validado.
- La partición de prueba ya está consumida: futuras mejoras necesitan datos o
  particiones nuevas para una evaluación limpia.

### Reproducir los experimentos

El repositorio tiene dos partes separadas:
- **`ml/`:** el modelo en Python, que es la fuente de verdad.
- **`web/`:** el sitio estático que consume los artefactos generados por `ml/`.

1. Descarga el dataset (ver abajo) y guarda `perfumes.jsonl` en `ml/data/crudo/`.
2. Desde `ml/`, instala las dependencias con [uv](https://docs.astral.sh/uv/): `uv sync`
3. Genera el catálogo filtrado (`ml/data/perfumes_final.jsonl`, 11,144 perfumes):
   `uv run python scripts/crear_catalogo.py`
4. Ejecuta los scripts en orden (desde `ml/`):

| Script (`ml/scripts/`) | Qué hace |
|---|---|
| `crear_catalogo.py` | Catálogo filtrado desde el crudo de Kaggle |
| `crear_split.py` | Partición desarrollo / prueba |
| `exp00b_baselines_dev.py` | Líneas base en desarrollo |
| `exp01_idf.py`, `exp01b_idf_sin_raros.py` | Acordes con IDF |
| `exp02_notas.py`, `exp02b_sin_misma_marca.py`, `exp02c_beta.py` | Bloque de notas |
| `exp03_prueba.py prueba` | Evaluación final en prueba |
| `crear_split_cuestionario.py` | Partición ajuste / validación del cuestionario |
| `exp04_cuestionario.py` … `exp07_excluir_coleccion_ancla.py` | Cuestionario |
| `demo_cuestionario.py` | Demo con perfiles de ejemplo |
| `build_artifacts.py` | Artefactos de la web (`web/public/data/`) y golden tests (`web/tests/`) |

Código reutilizable en `ml/src/perfumecrush/`:
- `evaluacion.py`: catálogo, vectores, evaluador y bootstrap;
- `cuestionario.py`: el recomendador;
- `simulador.py`: los perfiles simulados.

---

## Exp 0 — Líneas base (2026-11-30)

**Qué cambió:** primer registro. Se reproduce el baseline de acordes en un script limpio,
se construye el evaluador y se comparan cuatro referencias. Sin mejoras.

### Configuración

- **Catálogo:** `data/perfumes_final.jsonl`, 11,144 perfumes, 86 acordes distintos.
- **Verdad de campo:** `similar.reminds_me_of` con `up_votes > down_votes`,
  votos totales >= 20, perfume dentro del catálogo y distinto del propio.
- **Perfumes evaluables:** los que tienen >= 3 relevantes → **3,504 de 11,144 (31.4 %)**.
  Relevantes por perfume: mediana 4, media 5.4, máx 20.
- **Métricas (k = 10)**, el propio perfume nunca se recomienda:
  - hit rate@10: fracción de perfumes con al menos un relevante en el top 10.
  - recall@10: `aciertos / min(|relevantes|, 10)` (techo alcanzable = 1).
- **Validación del evaluador:** un oráculo que devuelve los relevantes saca 1.0 / 1.0.
- **Sin** la regla de máximo 2 por colección (aplica solo al top final de la web).

### Modelos

| Modelo | Definición |
|---|---|
| Aleatorio | 10 perfumes al azar; media de 5 semillas (42–46) |
| Popularidad | los 10 con más `people` (iguales para todos) |
| Acordes coseno (v0) | vector de acordes `strength/100`, normalizado L2, top 10 por coseno |
| also_liked | `similar.also_liked` en el orden de Fragrantica, filtrado al catálogo (99.9 % con 10 candidatos) |

### Resultados (3,504 perfumes)

| Modelo | hit rate@10 | recall@10 |
|---|---|---|
| Aleatorio (5 semillas) | 0.0056 (±0.0014) | 0.0010 (±0.0003) |
| Popularidad | 0.0474 | 0.0107 |
| **Acordes coseno (v0)** | 0.4384 | **0.1446** |
| also_liked (Fragrantica) | **0.4678** | 0.1295 |

Error estándar aproximado de un hit rate ≈ ±0.0085.
El recall aleatorio medido (0.0010) coincide con el teórico k/(N−1) ≈ 0.0009.

### Solapamiento de aciertos (acordes vs. also_liked)

| | fracción de perfumes |
|---|---|
| Aciertan ambos | 0.223 |
| Solo acordes | 0.215 |
| Solo also_liked | 0.244 |
| Ninguno | 0.317 |

Si fueran independientes, "ambos" sería 0.205: el solapamiento real (0.223) es apenas mayor.
La unión de los dos acierta en el **68.3 %** de los perfumes.

### Conclusión

- Acordes (86 números por perfume, sin datos de usuarios) es ~10× mejor que popularidad
  y empata con la señal colaborativa de Fragrantica: gana en recall, pierde ~3 pp en hit rate.
- El punto débil es el recall (14.5 %): acertamos alguno, pero recuperamos pocos parecidos.
- Acordes y also_liked aciertan en perfumes **casi independientes**. Son señales
  complementarias; combinarlas podría acercarse al 68 % de la unión.
  Ojo: also_liked no existe para perfumes nuevos (arranque en frío).

### Abierto para próximos experimentos

- Mejoras del vector de contenido (p. ej. notas, ponderación de acordes).
- Combinación contenido + señal colaborativa.

---

## Exp 0b — Líneas base solo sobre desarrollo (2026-11-30)

**Qué cambió:** se crea una partición fija de los 3,504 perfumes evaluables
(`scripts/crear_split.py`, semilla 42, ids en `data/split.json`):
**desarrollo 2,453 (70 %)** y **prueba 1,051 (30 %)**. Solo se parten los perfumes
*consultados*; los candidatos siguen siendo los 11,144 del catálogo.
Desde aquí se reporta solo sobre desarrollo; la prueba no se toca hasta que se pida.
Mismas reglas y modelos que Exp 0. Script: `scripts/exp00b_baselines_dev.py`.

Las dos partes son comparables: relevantes por perfume 5.33 (dev) vs 5.48 (prueba);
mediana de `people` 1,129 vs 1,156.

### Resultados (2,453 perfumes de desarrollo)

| Modelo | hit rate@10 | recall@10 | EE hit rate |
|---|---|---|---|
| Aleatorio (5 semillas) | 0.0050 (±0.0015) | 0.0010 (±0.0003) | 0.0014 |
| Popularidad | 0.0461 | 0.0101 | 0.0042 |
| **Acordes coseno (v0)** | 0.4468 | **0.1470** | 0.0100 |
| also_liked (Fragrantica) | **0.4598** | 0.1272 | 0.0101 |

EE = error estándar de una proporción, sqrt(p(1−p)/n).

### Conclusión

- Los números cambian poco respecto a Exp 0 (acordes v0: 0.438 → 0.447 hit, 0.145 → 0.147 recall).
- El error estándar del hit rate sube de ~0.0085 a ~0.0100 (factor sqrt(3504/2453) ≈ 1.2).
- La ventaja de also_liked en hit rate baja a 1.3 pp, del orden de un error estándar:
  en desarrollo ya no es claramente distinta de acordes v0. Acordes sigue ganando en recall.
- **Referencia para los próximos experimentos: acordes v0 en desarrollo = 0.4468 / 0.1470.**

---

## Exp 1 — Acordes ponderados con IDF (2026-11-30)

**Qué cambió:** cada acorde se multiplica por su IDF antes de normalizar y usar coseno:
peso = `(strength/100) × idf`, con `idf = ln((1+N)/(1+df)) + 1` (variante suavizada de
scikit-learn), N = 11,144 perfumes del catálogo, df = perfumes en que aparece el acorde.
No usa votos de `reminds_me_of` (sin fuga). Solo desarrollo (2,453 perfumes).
Script: `scripts/exp01_idf.py`.

**Hipótesis:** compartir un acorde raro es más informativo que compartir uno común.
Predicción previa: mejora un poco el recall.

IDF va de 1.40 (woody, en 7,461 perfumes) a 9.63 (acordes en 1 solo perfume).

### Resultados (desarrollo)

| Modelo | hit rate@10 | recall@10 |
|---|---|---|
| Acordes v0 (Exp 0b) | 0.4468 | 0.1470 |
| **Acordes IDF** | **0.4513** | **0.1538** |

### Bootstrap pareado (1000 remuestreos de perfumes, semilla 42)

| Métrica | Diferencia IDF − v0 | IC 95 % | Remuestreos ≤ 0 |
|---|---|---|---|
| hit rate@10 | +0.0045 | [−0.0102, +0.0188] | 26.4 % |
| recall@10 | **+0.0069** | **[+0.0017, +0.0121]** | 0.3 % |

En hit rate: 138 perfumes pasan de fallo a acierto y 127 de acierto a fallo.

### Conclusión

- **El recall mejora de forma real**: +0.69 pp (≈ +4.7 % relativo), con el IC 95 % por encima de 0.
  Se cumple la predicción.
- **El hit rate no cambia de forma detectable**: el IC incluye el 0. IDF reordena
  (≈ 265 perfumes cambian de acierto/fallo, casi equilibrados) más que acertar en perfumes nuevos.
- Lectura: IDF ayuda a encontrar *más* parecidos donde ya se acertaba alguno.
- Ganancia pequeña pero sin coste: candidato a nueva referencia de contenido.

### Abierto

- Hay acordes que aparecen en 1–2 perfumes y parecen ruido o variantes de otros
  ("Pear", "spice", "foresty", "asphault"). Con IDF pesan ~9.6. No se tocaron.

---

## Exp 1b — IDF sin acordes raros, df < 5 (2026-11-30)

**Qué cambió:** igual que Exp 1, pero se eliminan los 16 acordes que aparecen en menos de
5 perfumes antes de calcular IDF: Pear, asphault, clay, foresty, gasoline, hot iron, milky,
oily, paper, plastic, rubber, sake, spice, tennis ball, varnish, vinyl.
Afectan a 29 perfumes del catálogo (2 de ellos son consultas de desarrollo); ninguno queda
sin acordes. El IDF de los acordes restantes no cambia. Comparado contra Exp 1.
Script: `scripts/exp01b_idf_sin_raros.py`.

**Predicción previa:** ningún cambio detectable (afecta a muy pocos perfumes).

### Resultados (desarrollo, 2,453 perfumes)

| Modelo | hit rate@10 | recall@10 |
|---|---|---|
| Exp 1 (IDF) | 0.4513 | 0.1538 |
| Exp 1b (IDF, df >= 5) | 0.4509 | 0.1537 |

| Diferencia 1b − 1 | Valor | IC 95 % | Remuestreos ≤ 0 |
|---|---|---|---|
| hit rate@10 | −0.0004 | [−0.0012, 0.0000] | 100 % |
| recall@10 | −0.0002 | [−0.0006, +0.0002] | 87 % |

Solo cambia la métrica de 5 perfumes de desarrollo (los 2 afectados directamente y otros
3 cuyo top 10 incluía o excluye a alguno de los 29 perfumes modificados).

### Conclusión

- Sin efecto práctico: −0.0004 en hit rate equivale a 1 perfume de 2,453 que pierde su acierto.
  El IC del hit rate toca el 0 por arriba; con un cambio tan pequeño y discreto
  (1 perfume) no se interpreta como un empeoramiento real.
- Como métrica, Exp 1 y Exp 1b son equivalentes. La decisión entre ambos es de
  limpieza de datos, no de rendimiento.

---

## Exp 2 — Notas como segundo bloque (2026-11-30)

**Qué cambió:** al bloque de acordes de Exp 1b (IDF, df >= 5) se le añade un bloque de notas.
- Notas: niveles top/middle/base + lista plana (1,741 perfumes solo tienen plana),
  identificadas por `slug`; 1,125 notas distintas, 8.3 con peso > 0 por perfume.
- Peso por nota = `weight/100 × idf_nota` (IDF suavizado sobre el catálogo; rango 1.86–10.32).
- Nota repetida entre niveles (958 perfumes) → peso máximo (decisión del usuario).
- Si todos los pesos del perfume son 0 (56 perfumes), cada nota vale 1 (presencia).
  Notas con weight 0 en perfumes con otros pesos > 0 valen 0.
- Cada bloque se normaliza L2, las notas se multiplican por β y se concatenan:
  `sim = (cos_acordes + β²·cos_notas) / (1 + β²)`.
- β ∈ {0.5, 1.0}, elegido en desarrollo. Script: `scripts/exp02_notas.py`.

**Predicción previa:** mejoran hit rate y recall; gana β = 0.5 (notas más ruidosas).

### Resultados (desarrollo, 2,453 perfumes)

| Modelo | hit rate@10 | recall@10 |
|---|---|---|
| Exp 1b (solo acordes) | 0.4509 | 0.1537 |
| Exp 2, β = 0.5 | 0.5283 | 0.1924 |
| **Exp 2, β = 1.0** | **0.5499** | **0.2020** |

### Bootstrap pareado (1000 remuestreos, semilla 42)

| Comparación | Δ hit rate@10 [IC 95 %] | Δ recall@10 [IC 95 %] |
|---|---|---|
| β = 0.5 − Exp 1b | +0.0775 [+0.0636, +0.0925] | +0.0388 [+0.0342, +0.0444] |
| β = 1.0 − Exp 1b | **+0.0991 [+0.0827, +0.1174]** | **+0.0484 [+0.0418, +0.0553]** |
| β = 1.0 − β = 0.5 | +0.0216 [+0.0098, +0.0338] | +0.0096 [+0.0045, +0.0147] |

En los tres casos, 0 de 1000 remuestreos dan diferencia ≤ 0.

### Conclusión

- **Las notas son la mayor mejora hasta ahora:** +9.9 pp de hit rate (+22 % relativo) y
  +4.8 pp de recall (+31 % relativo) frente a solo acordes. Diferencias claramente reales.
- **β elegido = 1.0** (acordes y notas pesan igual); supera a β = 0.5 en ambas métricas
  con IC por encima de 0. La predicción de β = 0.5 fue incorrecta.
- El contenido (0.550 hit) supera ya a also_liked en desarrollo (0.460, Exp 0b),
  sin usar datos de comportamiento.
- Nota metodológica: β se eligió mirando desarrollo, así que 0.5499 / 0.2020 es
  ligeramente optimista; el número honesto saldrá de prueba cuando se pida.
- **Nueva referencia: Exp 2 con β = 1.0 → 0.5499 / 0.2020.**

### Abierto

- β = 1.0 es el extremo de la rejilla probada: podría rendir aún más con β > 1.
- 574 de las 1,125 notas aparecen en < 5 perfumes (no se filtraron).

---

## Exp 2b — Acordes vs acordes+notas sin perfumes de la misma marca (2026-11-30)

**Qué cambió:** misma comparación que Exp 2 (acordes Exp 1b vs acordes+notas β = 1.0),
pero para cada perfume consultado se excluyen de los **candidatos** y de los **relevantes**
los perfumes de su misma marca (`brand`, 923 marcas sin variantes). Siguen siendo
evaluables los que conservan >= 3 relevantes. Solo desarrollo.
Script: `scripts/exp02b_sin_misma_marca.py`.

**Pregunta:** ¿la mejora de las notas viene de encontrar flankers de la misma marca
(listas de notas casi idénticas) o también parecidos entre marcas?

**Predicción previa:** quedan ~1,600–1,800 evaluables; hit rate ~0.30 (acordes) y
~0.37 (acordes+notas); la ventaja de las notas se reduce a ~+5–7 pp pero sigue siendo real.

### Datos

- 2,651 de 13,075 relevantes de desarrollo (20.3 %) son de la misma marca.
- Evaluables sin misma marca: **1,894 de 2,453 (77.2 %)**.

### Resultados (1,894 perfumes de desarrollo, sin misma marca)

| Modelo | hit rate@10 | recall@10 |
|---|---|---|
| Exp 1b acordes | 0.3949 | 0.1317 |
| **Exp 2 acordes+notas, β = 1.0** | **0.4852** | **0.1730** |

| Diferencia (acordes+notas − acordes) | Valor | IC 95 % | Remuestreos ≤ 0 |
|---|---|---|---|
| hit rate@10 | +0.0903 | [+0.0697, +0.1098] | 0 % |
| recall@10 | +0.0413 | [+0.0336, +0.0483] | 0 % |

### Conclusión

- **La mejora de las notas no depende de la misma marca.** Sin flankers la ganancia es
  +9.0 pp de hit rate (+23 % relativo) y +4.1 pp de recall (+31 % relativo), prácticamente
  igual que con todas las marcas (+9.9 pp, +22 %; +4.8 pp, +31 %).
- Ambos modelos bajan (la tarea es más difícil), pero menos de lo previsto: 0.395 y 0.485
  frente a 0.30 y 0.37 predichos. La predicción subestimó a los dos modelos.
- Para el producto: las notas ayudan a encontrar **alternativas de otras marcas**, que es
  justamente lo que interesa a quien busca "parecidos a uno".
- Los valores absolutos no son directamente comparables con Exp 2 (subconjunto y
  candidatos distintos); lo comparable es la diferencia pareada.

---

## Exp 2c — Ampliar β a {1.5, 2, 3} (2026-11-30)

**Qué cambió:** misma representación que Exp 2 (acordes Exp 1b + notas IDF), con
β ∈ {1.5, 2, 3}, comparados contra β = 1.0. Solo desarrollo, evaluación estándar.
La matriz de notas pasa al módulo común (`matriz_notas`, mismas reglas que Exp 2).
Script: `scripts/exp02c_beta.py`.

**Predicción previa:** β = 1.5 iguala o mejora ligeramente a 1.0; β = 3 queda por debajo.
**Regla de elección (fijada antes):** mayor recall@10, pero solo se cambia de β = 1.0 si el
bootstrap pareado contra 1.0 es significativo en recall.

### Resultados (desarrollo, 2,453 perfumes)

| β | peso de las notas β²/(1+β²) | hit rate@10 | recall@10 |
|---|---|---|---|
| 0.5 (Exp 2) | 0.20 | 0.5283 | 0.1924 |
| **1.0** | **0.50** | **0.5499** | **0.2020** |
| 1.5 | 0.69 | 0.5357 | 0.1974 |
| 2.0 | 0.80 | 0.5296 | 0.1938 |
| 3.0 | 0.90 | 0.5202 | 0.1882 |

### Bootstrap pareado contra β = 1.0 (1000 remuestreos, semilla 42)

| Comparación | Δ hit rate@10 [IC 95 %] | Δ recall@10 [IC 95 %] |
|---|---|---|
| β = 1.5 − 1.0 | −0.0143 [−0.0232, −0.0061] | −0.0046 [−0.0077, −0.0016] |
| β = 2.0 − 1.0 | −0.0204 [−0.0314, −0.0110] | −0.0082 [−0.0125, −0.0044] |
| β = 3.0 − 1.0 | −0.0298 [−0.0416, −0.0183] | −0.0138 [−0.0185, −0.0095] |

### Conclusión

- **Se mantiene β = 1.0.** Todo β > 1 empeora de forma significativa en ambas métricas, y el
  empeoramiento crece con β. La predicción de que β = 1.5 igualaría a 1.0 fue incorrecta.
- La curva tiene su máximo cerca de β = 1 (rejilla 0.5–3): acordes y notas aportan
  información complementaria y conviene que pesen igual. Ni el resumen (acordes) ni el
  detalle (notas) bastan por sí solos.
- Con 5 valores de β probados en desarrollo, el 0.5499 / 0.2020 es algo optimista;
  la referencia sigue siendo **Exp 2, β = 1.0**.

---

## Exp 3 — Evaluación final en prueba (2026-11-30)

**Qué cambió:** se abre por primera y única vez la parte de prueba (1,051 perfumes).
Modelos congelados tal como se eligieron en desarrollo, sin ningún ajuste posterior.
Script: `scripts/exp03_prueba.py`. Protocolo:
1. El script se verificó en desarrollo: reproduce exactamente Exp 0b, 1b y 2.
2. Se congeló en un commit (`dd63259`) **antes** de ejecutarlo sobre prueba.
3. Se ejecutó una vez sobre prueba; salida guardada en `data/resultados/exp03_prueba.txt`.

**Predicción previa:** se mantiene el orden; acordes+notas baja algo respecto a desarrollo
(~0.53–0.55) por haber elegido β mirando desarrollo.

### Resultados (prueba, 1,051 perfumes)

| Modelo | hit rate@10 | recall@10 | (desarrollo: hit / recall) |
|---|---|---|---|
| Popularidad | 0.0504 | 0.0122 | 0.0461 / 0.0101 |
| also_liked (Fragrantica) | 0.4862 | 0.1351 | 0.4598 / 0.1272 |
| Acordes v0 | 0.4186 | 0.1391 | 0.4468 / 0.1470 |
| Acordes IDF (1b) | 0.4291 | 0.1385 | 0.4509 / 0.1537 |
| **Acordes+notas β = 1.0** | **0.5024** | **0.1834** | 0.5499 / 0.2020 |

### Bootstrap pareado: acordes+notas − otros (1000 remuestreos, semilla 42)

| Contra | Δ hit rate@10 [IC 95 %] | Δ recall@10 [IC 95 %] |
|---|---|---|
| Popularidad | +0.4520 [+0.4186, +0.4872] | +0.1712 [+0.1575, +0.1858] |
| also_liked | +0.0162 [−0.0266, +0.0590] | **+0.0483 [+0.0318, +0.0655]** |
| Acordes v0 | +0.0837 [+0.0571, +0.1123] | +0.0443 [+0.0329, +0.0554] |
| Acordes IDF (1b) | +0.0733 [+0.0475, +0.0990] | +0.0449 [+0.0343, +0.0543] |

### Conclusión

- **El modelo final (acordes+notas, β = 1.0) es el mejor en prueba:** 0.502 hit rate y
  0.183 recall. Supera con claridad a todas las variantes de solo acordes (+7–8 pp hit,
  +4.4 pp recall) y a popularidad.
- **Contra also_liked:** empata en hit rate (IC incluye 0) y gana en recall (+4.8 pp, IC > 0),
  sin usar datos de comportamiento y funcionando con perfumes nuevos.
- **La caída respecto a desarrollo (−4.8 pp hit) no es solo optimismo por elegir β:**
  acordes v0, que nunca se ajustó, también cae (−2.8 pp) y also_liked sube (+2.6 pp).
  Parte de la diferencia es que la muestra de prueba es algo más difícil para el contenido;
  el resto (~2 pp) es compatible con el optimismo de selección y con ruido
  (EE del hit rate en prueba ≈ 0.015).
- **Lo que no se replicó:** la mejora de IDF en recall (Exp 1, +0.69 pp en desarrollo) no
  aparece en prueba (0.1385 vs 0.1391). Era un efecto pequeño; IDF se mantiene porque
  forma parte del modelo final validado, pero su aporte aislado no está demostrado.
- Predicción: orden correcto salvo also_liked, que en prueba supera a acordes solos;
  la caída de acordes+notas fue mayor de lo previsto (0.502 vs 0.53–0.55).
- **Este es el número a reportar en el portafolio.** La parte de prueba queda consumida:
  futuras mejoras deberán validarse con una nueva partición o datos nuevos.

---

## Exp 4 — Recomendador del cuestionario, pesos iniciales (solo ajuste) (2026-11-30)

**Qué cambió:** primera implementación del cuestionario según `docs/diseno_cuestionario.md`
(7 decisiones confirmadas; sin máximo por marca, solo 2 por colección).
- Código: `src/perfumecrush/cuestionario.py` (recomendador), `src/perfumecrush/simulador.py`
  (perfiles simulados y métricas), `scripts/exp04_cuestionario.py`.
- Subdivisión de desarrollo (`scripts/crear_split_cuestionario.py`, semilla 42,
  `data/split_cuestionario.json`): **ajuste 1,717 / validación 736**. Solo se usó ajuste.
- Pesos iniciales: w_fam = w_anc = 1, λ_ctx = 0.3, λ_rej = 0.5, λ_q = 0.05.
- Escenario A = solo cuestionario; B = cuestionario + 1 ancla (un relevante de t).
  Ruido 0 = respuestas perfectas; ruido 1 = una familia cambiada y temporada al azar (p = 0.3).
- Los tres sistemas se evalúan sobre los mismos perfiles (bootstrap pareado).
  Salida completa: `data/resultados/exp04_ajuste.txt`.
- *Corrección posterior:* 31 perfumes tienen vectores idénticos a otro (p. ej. Molecule 01
  y un clon), lo que crea empates exactos. El orden se hizo estable (desempate por fila);
  esto movió solo la 3.ª decimal de "solo similitud" en el escenario B. Tablas actualizadas.

Tamaño de los prototipos (perfumes por familia dominante): de 1,735 (dulce/gourmand)
a 196 (fresca/acuática).

### Resultados (ajuste, 1,717 perfiles por condición; 0 omitidos)

| Esc. | Ruido | Sistema | hit@10 (G) | recall@10 (G) | recall@10 (rel sin t) | % rechazado ≥ 50 | encaje temporada |
|---|---|---|---|---|---|---|---|
| A | 0 | popularidad | 0.075 | 0.013 | 0.015 | 25.8 % | 0.53 |
| A | 0 | solo similitud | 0.147 | 0.031 | 0.021 | 0 % | 0.65 |
| A | 0 | **completo** | **0.244** | **0.054** | **0.030** | 0 % | **0.72** |
| A | 1 | popularidad | 0.075 | 0.013 | **0.015** | 26.3 % | 0.44 |
| A | 1 | solo similitud | 0.039 | 0.007 | 0.005 | 0 % | 0.49 |
| A | 1 | completo | 0.077 | 0.015 | 0.009 | 0 % | 0.56 |
| B | 0 | popularidad | 0.062 | 0.012 | 0.015 | 26.0 % | 0.53 |
| B | 0 | solo similitud | 0.482 | 0.165 | 0.139 | 0 % | 0.68 |
| B | 0 | **completo** | **0.520** | **0.180** | 0.137 | 0 % | **0.72** |
| B | 1 | popularidad | 0.063 | 0.013 | 0.016 | 26.7 % | 0.44 |
| B | 1 | solo similitud | 0.447 | 0.152 | 0.131 | 0 % | 0.55 |
| B | 1 | completo | 0.495 | 0.168 | 0.130 | 0 % | 0.58 |

Género excluido en el top 10: 0 % en todos los sistemas. Marcas distintas en el top 10:
~9.2–9.4 (cuestionario) vs 8.5 (popularidad). Mediana de `people` del top 10: ~920–990
(cuestionario; catálogo 774) vs ~33,000 (popularidad).

### Bootstrap pareado: completo − solo similitud (Δ [IC 95 %])

| Esc. | Ruido | hit@10 (G) | recall@10 (rel sin t) |
|---|---|---|---|
| A | 0 | +0.097 [+0.080, +0.113] | +0.009 [+0.006, +0.012] |
| A | 1 | +0.038 [+0.028, +0.049] | +0.003 [+0.002, +0.005] |
| B | 0 | +0.038 [+0.024, +0.054] | −0.002 [−0.008, +0.004] |
| B | 1 | +0.048 [+0.032, +0.063] | −0.001 [−0.007, +0.005] |

Completo − popularidad: gana con claridad en todo salvo **A con ruido 1**:
hit +0.002 [−0.016, +0.020] (empate) y recall sin t −0.007 [−0.010, −0.003] (pierde).

### Conclusión

- **Las reglas funcionan:** 0 % de acordes rechazados prominentes y 0 % de género excluido
  (popularidad: ~26 % de top con un acorde rechazado). Más diversidad de marcas y sin sesgo
  hacia lo popular.
- **El contexto ayuda sobre todo a encontrar a t, no a sus parecidos.** En B, el modelo
  completo gana +4–5 pp de hit en G, pero 0 en recall de relevantes sin t. Es la
  **circularidad** prevista en el diseño: temporada, momento e intensidad del perfil salen
  del propio t, así que el contexto favorece a t. La métrica honesta es recall (rel sin t).
- **Solo cuestionario es una tarea difícil:** con respuestas perfectas acierta en el 24 % de
  los perfiles; con ruido cae al 8 %, empatado con popularidad en hit y peor en recall sin t.
  Las familias son una descripción gruesa; con 1 ancla el rendimiento se acerca al de Exp 2.
- **Implicación para el ajuste de pesos:** el criterio del diseño (recall@10 sobre G)
  premiaría subir λ_ctx por la circularidad. Antes de la rejilla hay que decidir el criterio.

---

## Exp 5a — Rejilla de pesos del cuestionario (solo ajuste) (2026-11-30)

**Qué cambió:** búsqueda en rejilla de λ_ctx ∈ {0, 0.15, 0.3, 0.6}, λ_rej ∈ {0.25, 0.5, 1},
λ_q ∈ {0, 0.05, 0.1} (36 configuraciones) sobre los 1,717 perfiles de ajuste en los 4
escenarios. Script: `scripts/exp05_rejilla_pesos.py`; resultados por perfil en
`data/resultados/exp05_rejilla_ajuste.csv`.

**Criterio (confirmado por el usuario):** recall@10 de relevantes **sin t**, promediado en
A0/A1/B0/B1, con 100 % de cumplimiento (se cumplió en las 36). Regla fijada antes: solo
se cambia de los pesos iniciales si el bootstrap pareado (unidad = perfume t, media de sus
4 condiciones) da IC 95 % > 0.

**Predicción previa:** gana λ_ctx bajo (0–0.15); λ_rej casi no importa; λ_q algo mayor ayuda
un poco; ninguna diferencia significativa → se mantienen los iniciales.

### Resultados (ajuste)

| Configuración | rel A0 | rel A1 | rel B0 | rel B1 | **criterio** | hit@10 (G) |
|---|---|---|---|---|---|---|
| **ctx=0.3, rej=0.25, q=0.1** (mejor) | 0.0303 | 0.0092 | 0.1441 | 0.1353 | **0.0797** | 0.3315 |
| ctx=0.3, rej=0.25, q=0.05 | 0.0303 | 0.0086 | 0.1430 | 0.1344 | 0.0791 | 0.3298 |
| ctx=0.6, rej=0.25, q=0.1 | 0.0306 | 0.0110 | 0.1418 | 0.1319 | 0.0788 | 0.3438 |
| ctx=0.3, rej=0.5, q=0.05 (iniciales, puesto 11/36) | 0.0301 | 0.0086 | 0.1373 | 0.1301 | 0.0765 | 0.3342 |

Efecto medio de cada λ sobre el criterio (promediando el resto de la rejilla):

| λ_ctx | 0 | 0.15 | 0.3 | 0.6 |
|---|---|---|---|---|
| criterio | 0.0717 | 0.0743 | **0.0758** | 0.0748 |

| λ_rej | 0.25 | 0.5 | 1.0 |
|---|---|---|---|
| criterio | **0.0776** | 0.0745 | 0.0704 |

| λ_q | 0 | 0.05 | 0.1 |
|---|---|---|---|
| criterio | 0.0734 | 0.0743 | **0.0749** |

Bootstrap pareado mejor − iniciales: criterio **+0.0032 [+0.0019, +0.0045]** (significativo);
hit@10 (G) −0.0026 [−0.0061, +0.0007] (sin diferencia).

### Conclusión

- **Pesos elegidos: λ_ctx = 0.3, λ_rej = 0.25, λ_q = 0.1** (+4 % relativo en el criterio).
- **λ_rej es el peso que más importa, y mejor bajo:** la penalización suave castiga también a
  parecidos legítimos que tienen un toque leve (< 50) de una familia rechazada. El filtro duro
  ya garantiza el cumplimiento. La predicción "λ_rej casi no importa" fue incorrecta.
- **λ_ctx = 0.3 sí ayuda a encontrar parecidos** (no solo a t), aunque poco; 0.6 empeora.
  La predicción de λ_ctx bajo fue incorrecta.
- λ_q más alto ayuda ligeramente (predicción correcta).
- **Aviso:** λ_rej = 0.25 y λ_q = 0.1 están en el borde de la rejilla; valores más extremos
  podrían rendir más (no se probaron: la rejilla se fijó antes).
- Elegido entre 36 opciones mirando ajuste → 0.0797 es optimista; el número honesto
  saldrá de validación.

---

## Exp 5b — Cuestionario en validación (una sola vez) (2026-11-30)

**Qué cambió:** evaluación única sobre la parte de **validación** (736 perfumes) con los pesos
congelados de Exp 5a. Script: `scripts/exp05_validacion.py`. Protocolo como Exp 3:
1. Verificado en ajuste: reproduce exactamente Exp 5a (0.0765 / 0.3342 iniciales,
   0.0797 / 0.3315 ajustados).
2. Congelado en commit `453e946` antes de ejecutarlo en validación.
3. Una ejecución; salida en `data/resultados/exp05_validacion.txt`.

Sistemas: popularidad (género), solo similitud (λ = 0), pesos iniciales y
**pesos ajustados (λ_ctx = 0.3, λ_rej = 0.25, λ_q = 0.1)**.

### Resultados (validación, 736 perfiles por condición; 0 omitidos)

Criterio = recall@10 de relevantes sin t, media de las 4 condiciones:

| Sistema | criterio | hit@10 (G) |
|---|---|---|
| Popularidad (género) | 0.0132 | 0.0632 |
| Solo similitud | 0.0816 | 0.2724 |
| Pesos iniciales | 0.0822 | 0.3173 |
| **Pesos ajustados** | **0.0876** | **0.3213** |

Por escenario (recall@10 rel sin t):

| Esc. | Ruido | Popularidad | Solo similitud | Iniciales | **Ajustados** |
|---|---|---|---|---|---|
| A | 0 | 0.015 | 0.019 | 0.026 | **0.027** |
| A | 1 | **0.015** | 0.005 | 0.010 | 0.009 |
| B | 0 | 0.011 | **0.162** | 0.152 | **0.162** |
| B | 1 | 0.012 | 0.140 | 0.141 | **0.151** |

Cumplimiento: 0 % de acordes rechazados ≥ 50 y 0 % de género excluido en los tres sistemas
del cuestionario (popularidad: 26–27 % con un acorde rechazado).

### Bootstrap pareado: ajustados − otros (unidad = perfume t)

| Contra | Δ criterio [IC 95 %] | Δ hit@10 (G) [IC 95 %] |
|---|---|---|
| Pesos iniciales | **+0.0054 [+0.0034, +0.0076]** | +0.0041 [−0.0007, +0.0095] |
| Solo similitud | **+0.0060 [+0.0018, +0.0102]** | +0.0489 [+0.0384, +0.0601] |
| Popularidad | +0.0743 [+0.0662, +0.0830] | +0.2582 [+0.2330, +0.2816] |

### Conclusión

- **La mejora de la rejilla se replica en validación:** +0.0054 sobre los iniciales
  (+6.6 % relativo), incluso algo mayor que en ajuste (+0.0032). Los pesos ajustados quedan
  como **pesos finales del cuestionario**.
- **Por qué:** con λ_rej = 0.5 la penalización suave perjudicaba a parecidos legítimos
  (en B0 los iniciales quedaban por debajo de solo similitud: 0.152 vs 0.162). Con 0.25 se
  recupera, y el contexto y la calidad suman algo encima.
- **Debilidad que persiste:** solo cuestionario con respuestas imprecisas (A1) no supera a
  popularidad (recall sin t 0.009 vs 0.015; hit 0.056 vs 0.075). Las familias son una
  descripción demasiado gruesa cuando el usuario se equivoca en una.
- **Implicación para la web:** pedir al menos un perfume que guste es lo que más valor aporta
  (B: ~0.15–0.16 de recall de parecidos frente a ~0.01–0.03 sin ancla).
- La validación queda consumida para el cuestionario; los valores absolutos aquí son algo
  más altos que en ajuste (muestra más fácil), no un efecto del ajuste.

---

## Exp 6 — Resultados por secciones de popularidad (solo ajuste, descriptivo) (2026-11-30)

**Qué cambió:** nueva salida `recomendar_por_secciones()` en `cuestionario.py`. Recorre el
ranking (pesos ajustados de Exp 5a) una vez y llena dos secciones de 5:
**"Populares"** (tercio más votado del catálogo, people ≥ 1,167) y **"Menos conocidos"**
(tercio menos votado, people < 562). Máximo 2 por colección en el conjunto. El tercio medio
no se muestra. No se ajusta nada. Script: `scripts/exp06_secciones.py`; salida en
`data/resultados/exp06_secciones_ajuste.{txt,csv}`.

**Predicción previa:** Populares > Menos conocidos en recall, sobre todo por haber menos
relevantes de nicho; secciones juntas pierden poco frente al top 10; los menos conocidos
salen de muy abajo en el ranking (puesto mediano ≥ 30).

### Sesgo de la verdad de campo

Relevantes de ajuste por tercio de popularidad: **alto 55.6 %**, medio 25.7 %, bajo 18.7 %.
Solo el 54 % de los perfiles tiene algún relevante en el tercio bajo (93 % en el alto).

### Resultados (ajuste, media de las 4 condiciones)

| Lista | k | hit (G) | recall (rel sin t) | recall dentro de su tercio | puesto global mediano | people mediana |
|---|---|---|---|---|---|---|
| Top 10 global | 10 | 0.332 | 0.0797 | — | 5.5 | 999 |
| **Secciones juntas** | 10 | 0.316 | 0.0751 | — | 8.4 | 990 |
| Top 5 global | 5 | 0.263 | 0.0635 | — | 3.0 | 1,160 |
| Sección Populares | 5 | 0.264 | 0.0648 | 0.103 | 7.9 | 2,877 |
| Sección Menos conocidos | 5 | 0.116 | 0.0203 | 0.089 | 11.0 | 355 |

"Recall dentro de su tercio" = relevantes de ese tercio encontrados / min(relevantes de ese
tercio, 5), solo en perfiles que tienen alguno.

Recall (rel sin t) por condición:

| Lista | A0 | A1 | B0 | B1 |
|---|---|---|---|---|
| Top 10 global | 0.0303 | 0.0092 | **0.1441** | **0.1353** |
| Secciones juntas | **0.0306** | **0.0120** | 0.1326 | 0.1253 |

Bootstrap pareado (unidad = perfume t):
- Secciones juntas − top 10: recall **−0.0046 [−0.0076, −0.0018]**, hit −0.0156 [−0.0237, −0.0070].
- Populares − Menos conocidos: recall +0.0446 [+0.0398, +0.0494], hit +0.148 [+0.134, +0.162].

### Conclusión

- **Coste pequeño pero real:** las secciones pierden 0.0046 de recall (−6 % relativo) y 1.6 pp
  de hit frente al top 10 global. Con ancla (B) se pierde ~1 pp de recall; sin ancla y con
  ruido (A1) las secciones incluso **ganan** (0.0120 vs 0.0092): diversificar ayuda cuando el
  perfil es impreciso.
- **La sección Menos conocidos rinde poco en recall global, pero sobre todo por la verdad de
  campo:** dentro de su propio tercio encuentra 0.089 de los parecidos frente a 0.103 de
  Populares. El ranking es casi igual de bueno; lo que hay es muchos menos parecidos
  "menos conocidos" que encontrar (18.7 % de los relevantes).
- **Los menos conocidos no salen de muy abajo:** puesto global mediano 11 (predicción ≥ 30,
  incorrecta). El tercio bajo es un tercio del catálogo, así que hay candidatos cerca del top.
- **"Menos conocidos" ≠ "nicho":** en la demo salen Zara, Avon, Bath & Body Works: marcas
  masivas con pocos votos en Fragrantica. El nombre en la web debe ser "menos votados" o
  "menos conocidos", no "nicho".
- Esto también responde a la duda de sesgo: el modelo **no** es mucho peor encontrando
  parecidos poco votados; la evaluación global los infravalora porque la verdad de campo
  está concentrada en perfumes populares.
- *Cambio posterior (sin efecto en métricas):* la sección se renombró a **"Fuera del radar"** y
  se añadió la etiqueta "Marca conocida, pocas reseñas" (marca en el top 100 por votos
  totales). Ver `docs/diseno_cuestionario.md` §7.

---

## Exp 7 — Excluir la colección del ancla (solo ajuste, descriptivo) (2026-11-30)

**Qué cambió:** nueva regla dura en el cuestionario: además del ancla, se excluye toda su
colección (p. ej. ancla Dior Sauvage → fuera Sauvage EDP, Elixir, Parfum… 7 perfumes).
Decisión del usuario; activa por defecto (`EXCLUIR_COLECCION_ANCLA = True`). Exp 4–6 se
calcularon sin ella. Se mide en ajuste, escenario B (1 ancla), pesos ajustados, top 10,
con los mismos perfiles con y sin regla. Script: `scripts/exp07_excluir_coleccion_ancla.py`;
salida en `data/resultados/exp07_coleccion_ancla.txt`.

En los perfiles B de ajuste, el objetivo t comparte colección con el ancla en el 14 % de los
casos y el 12 % de los relevantes son de la colección del ancla.

### Resultados con la verdad de campo original

| Ruido | Regla | hit@10 (G) | recall@10 (rel sin t) | marcas distintas |
|---|---|---|---|---|
| 0 | sin | 0.518 | 0.144 | 9.17 |
| 0 | con | 0.442 | 0.116 | 9.25 |
| 1 | sin | 0.491 | 0.135 | 9.17 |
| 1 | con | 0.418 | 0.110 | 9.24 |

Con − sin (ruido 0): hit −0.076 [−0.089, −0.064], recall sin t −0.028 [−0.033, −0.023].

### Resultados con la verdad reducida (sin perfumes de la colección del ancla)

Evaluación justa: esos perfumes ya no son recomendables por diseño. 1,664 de 1,717 perfiles
conservan algún relevante.

| Ruido | Regla | hit@10 (G) | recall@10 (rel sin t) | marcas distintas |
|---|---|---|---|---|
| 0 | sin | 0.4519 | 0.1288 | 9.18 |
| 0 | con | **0.4543** | **0.1299** | 9.25 |
| 1 | sin | 0.4243 | 0.1197 | 9.18 |
| 1 | con | **0.4285** | **0.1207** | 9.24 |

Con − sin: hit +0.0024 [+0.0006, +0.0048] (ruido 0) y +0.0042 [+0.0012, +0.0072] (ruido 1);
recall sin t +0.0011 [+0.0002, +0.0026] y +0.0011 [+0.0003, +0.0020].

### Conclusión

- **La caída con la verdad original es mecánica:** el 12 % de los relevantes son flankers del
  ancla, que ahora se excluyen a propósito y la métrica cuenta como fallos.
- **Sobre lo que sí se puede recomendar, la regla mejora ligeramente** (+0.1 pp de recall,
  +0.2–0.4 pp de hit, IC > 0) y añade diversidad de marcas: los huecos de los flankers los
  ocupan parecidos de otras colecciones.
- Para el portafolio: las cifras de Exp 4–6 en el escenario B incluyen flankers del ancla
  como aciertos; con la regla activa, la cifra comparable es la de la verdad reducida
  (~0.13 de recall sin t).

---

## Nota técnica — Desempate por índice y reproducibilidad de Exp 4–6 (2026-11-30)

- `top_con_tope_coleccion` desempata ahora por **menor índice de fila** (contrato compartido con
  `web/src/motor.js`). Efecto medido: 0 de 600 casos golden cambian; en la verificación de
  Exp 5a (6,868 perfiles de ajuste) solo cambia "solo similitud": hit@10 (G) 0.2788 → 0.2790
  (1 perfil con empate exacto entre perfumes de vector idéntico). Ninguna cifra registrada de
  los modelos elegidos cambia.
- Los scripts de Exp 4, 5a, 5b y 6 fijan `excluir_coleccion_ancla=False`: se calcularon antes de
  la regla de Exp 7, que quedó activa por defecto y les impedía reproducir sus propios números.

---

## Exp 7b — Regla de colecciones en "parecidos a uno" (solo desarrollo, descriptivo) (2026-11-30)

**Qué cambió:** se mide la regla decidida para la web (CLAUDE.md): excluir la colección del
perfume consultado y máx. 2 por colección, con "otras versiones de esta línea" aparte.
Variantes sobre los 2,453 perfumes de desarrollo (prueba y validación no se tocan):
V0 = sin reglas (modelo de Exp 3), V1 = solo máx. 2 por colección, V2 = regla de CLAUDE.md.
Implementación de referencia: `ml/src/perfumecrush/web_referencia.py` (similitud en float64;
V0 reproduce exactamente Exp 3 en desarrollo: 0.5499 / 0.2020).
Script: `ml/scripts/exp07b_reglas_parecidos.py`; salida en `ml/data/resultados/exp07b_reglas_parecidos.txt`.

**Predicción previa:** verdad original: V2 −5 a −8 pp de hit y ~−3 pp de recall; V1 ~−1 pp.
Verdad reducida: V2 igual o algo mejor que V0 (+0.5 pp de hit); V1 ≈ V0.

El 13.6 % de los relevantes de desarrollo son de la colección consultada; el 29.8 % de los
perfumes tiene al menos uno.

### Verdad original (2,453 perfumes)

| Variante | hit@10 | recall@10 |
|---|---|---|
| V0 sin reglas | 0.5499 | 0.2020 |
| V1 máx. 2 por colección | 0.5471 | 0.1962 |
| V2 regla CLAUDE.md | 0.4688 | 0.1600 |

V1 − V0: hit −0.0029 [−0.0053, −0.0004], recall −0.0058 [−0.0075, −0.0043].
V2 − V0: hit **−0.0811 [−0.0913, −0.0701]**, recall **−0.0420 [−0.0468, −0.0376]**.

### Verdad reducida (sin relevantes de la colección consultada; 2,400 perfumes)

| Variante | hit@10 | recall@10 |
|---|---|---|
| V0 sin reglas | 0.4767 | 0.1788 |
| V1 máx. 2 por colección | 0.4762 | 0.1774 |
| V2 regla CLAUDE.md | **0.4792** | **0.1788** |

V1 − V0: hit −0.0004 [−0.0025, +0.0017], recall −0.0014 [−0.0024, −0.0004].
V2 − V0: hit +0.0025 [−0.0004, +0.0054], recall +0.0000 [−0.0013, +0.0014].

### Conclusión

- **La caída con la verdad original es la de los flankers:** V2 pierde 8.1 pp de hit y 4.2 pp
  de recall porque el 13.6 % de los "me recuerda a" son de la propia colección (EDP, Elixir…),
  que ahora se muestran aparte en "otras versiones de esta línea", no como recomendaciones.
  Algo mayor que lo predicho (−5 a −8 pp hit; −3 pp recall).
- **Sobre los parecidos de otras colecciones, la regla no cuesta nada:** V2 empata con V0
  (hit +0.25 pp, IC incluye 0; recall idéntico). Predicción correcta en dirección, efecto
  menor que +0.5 pp.
- V1 (solo el tope) cuesta un poco de recall incluso en la verdad reducida (−0.14 pp, IC < 0):
  limitar a 2 por colección sin excluir la propia deja entrar flankers que ocupan huecos.
- **Cifra honesta para la web ("parecidos a uno" con la regla):** ~0.48 de hit rate y ~0.18 de
  recall en desarrollo sobre parecidos de otras colecciones. La cifra de prueba (Exp 3, 0.502)
  corresponde al modelo sin reglas.
