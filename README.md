# PerfumeCrush

Recomendador de perfumes basado en contenido (proyecto de portafolio).
Objetivo: una web con cuestionario que recomienda perfumes y una búsqueda de
"parecidos a uno", con un modelo evaluado de forma medible.

## Estado actual

Baseline v0: cada perfume es un vector de 86 acordes (`strength/100`) y los parecidos
se buscan por similitud coseno. Evaluado contra los votos "me recuerda a" de la comunidad
(3,504 perfumes evaluables, k = 10):

| Modelo | hit rate@10 | recall@10 |
|---|---|---|
| Aleatorio | 0.006 | 0.001 |
| Popularidad | 0.047 | 0.011 |
| Acordes coseno (v0) | 0.438 | 0.145 |
| also_liked (Fragrantica) | 0.468 | 0.130 |

Detalles, reglas del evaluador y conclusiones en [EXPERIMENTS.md](EXPERIMENTS.md).

## Reproducir

1. Descarga el dataset (ver abajo) y genera el catálogo filtrado en `data/perfumes_final.jsonl`.
2. Instala dependencias con [uv](https://docs.astral.sh/uv/): `uv sync`
3. Ejecuta: `uv run python scripts/evaluar_baselines.py`

## Datos y licencia

Este proyecto usa el dataset **"Fragrantica Perfumes: Ratings, Notes, Votes & More"**,
publicado en Kaggle por **ledecanteur**:
<https://www.kaggle.com/datasets/ledecanteur/fragrantica-perfumes>, con datos originales de
[Fragrantica](https://www.fragrantica.com).

- Licencia de los datos: [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/).
- **Uso exclusivamente no comercial.**
- **Cambios realizados:** se filtró el catálogo (perfumes con `people >= 500`, o
  `year >= 2020` y `people >= 200`, descartando los que no tienen acordes) y se derivaron
  vectores de acordes y métricas de evaluación.
- Los datos **no se incluyen** en este repositorio; descárgalos de la fuente original.
- Este proyecto no enlaza ni redistribuye imágenes de Fragrantica.
- Proyecto independiente, sin afiliación con Fragrantica ni con Kaggle.

## Licencia

- **Código:** [MIT](LICENSE). Cubre solo el código fuente de este repositorio.
- **Datos:** no están cubiertos por la licencia MIT. Siguen bajo
  [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) (ver sección anterior),
  igual que cualquier material derivado de ellos (catálogo filtrado, vectores, modelos entrenados).
