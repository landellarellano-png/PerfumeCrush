# PerfumeCrush

Recomendador de perfumes basado en contenido (proyecto de portafolio).
Dos funciones:

1. **"Parecidos a uno"** (disponible en la web): eliges un perfume y devuelve los 10 más
   parecidos, más aparte "otras versiones de esta línea".
2. **Cuestionario** (disponible en la web, `cuestionario.html`): respondes género, familias que te gustan y que no, temporada, momento,
   intensidad y (opcional) perfumes que ya te gustan; devuelve dos secciones,
   *Populares* y *Fuera del radar*.

Todo se evalúa de forma medible contra los votos "me recuerda a" de la comunidad de
Fragrantica. Detalle de cada experimento en [EXPERIMENTS.md](EXPERIMENTS.md).
La web explica el método, las cifras y los límites para público general en
**"Cómo funciona"** (`web/como-funciona.html`, con una pestaña de detalle técnico).
<!-- Al desplegar: sustituir por el enlace público a /como-funciona.html -->

## Modelo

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

## Resultados

### "Parecidos a uno" — partición de prueba (1,051 perfumes, evaluada una sola vez)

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
> recall**, medida en **desarrollo** y no en prueba ([Exp 7b](EXPERIMENTS.md)). Si se cuentan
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

### Cuestionario — perfiles simulados, partición de validación (736 perfumes)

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

## Cómo se evaluó

- **Verdad de campo:** votos "me recuerda a" de Fragrantica con más votos a favor que en
  contra, ≥ 20 votos y perfume dentro del catálogo. Se evalúan los perfumes con ≥ 3 parecidos
  (3,504 de 11,144).
- **Particiones fijas** (semilla 42): desarrollo 70 % / prueba 30 %. Todas las decisiones
  se tomaron en desarrollo; prueba se usó una sola vez con el código congelado en un commit
  previo. El cuestionario se ajustó en un 70 % de desarrollo y se validó una vez en el 30 %
  restante.
- **Bootstrap pareado** (1,000 remuestreos de perfumes) para decidir si una diferencia es real.
- Cada experimento registra su predicción previa, resultados y conclusión en
  [EXPERIMENTS.md](EXPERIMENTS.md), incluidas las predicciones fallidas.

## Límites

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

## Reproducir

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

## Publicar (Vercel, plan Hobby)

En el panel del proyecto en Vercel hay que fijar **Root Directory = `web`**. Este ajuste vive en el
panel, no en `vercel.json`. Sin él se publicaría también `ml/` y no se aplicaría `web/.vercelignore`.

Además:
- **Framework Preset:** "Other", sin comando de build.
- **`web/vercel.json`** fija `"outputDirectory": "."`. Sin esa línea, Vercel publicaría solo
  `web/public/` ([documentación](https://vercel.com/docs/builds/configure-a-build)) y faltarían
  `index.html` y `src/`.
- **`web/.vercelignore`** deja fuera `tests/`, `package.json`, `servidor-local.mjs` y `src/API.md`.

Para probar en local: `cd web && npm test && npm start` (http://127.0.0.1:8080/).

## Datos y licencia

Este proyecto usa el dataset **"Fragrantica Perfumes: Ratings, Notes, Votes & More"**,
publicado en Kaggle por **ledecanteur**:
<https://www.kaggle.com/datasets/ledecanteur/fragrantica-perfumes>, con datos originales de
[Fragrantica](https://www.fragrantica.com).

- Licencia de los datos: [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/).
- **Uso exclusivamente no comercial.**
- **Cambios realizados:** se filtró el catálogo (perfumes con `people >= 500`, o
  `year >= 2020` y `people >= 200`, descartando los que no tienen acordes) y se derivaron
  vectores de acordes y notas y métricas de evaluación.
- Los **datos crudos no se incluyen** en este repositorio; descárgalos de la fuente original.
- **Sí se incluyen datos derivados**, bajo la misma licencia CC BY-NC-SA 4.0:
  - `web/public/data/`: nombre, marca y año de 11,144 perfumes, vectores de acordes y notas,
    y nombres de notas;
  - `web/tests/golden.json`: resultados esperados de los tests.
  
  Ver [`web/public/data/LICENCIA-DATOS.md`](web/public/data/LICENCIA-DATOS.md).
- Este proyecto no enlaza ni redistribuye imágenes de Fragrantica.
- Proyecto independiente, sin afiliación con Fragrantica ni con Kaggle.

## Licencia

- **Código:** [MIT](LICENSE). Cubre solo el código fuente de este repositorio.
- **Datos:** no están cubiertos por la licencia MIT. Siguen bajo
  [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) (ver sección anterior),
  igual que cualquier material derivado de ellos (catálogo filtrado, vectores, modelos entrenados).
