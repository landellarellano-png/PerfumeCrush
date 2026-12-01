# Licencia de los datos de esta carpeta

Los archivos de `web/public/data/` (`catalogo.json`, `manifest.json`, `modelo.bin`) y
`web/tests/golden.json` son **datos derivados** del dataset:

- **Título:** "Fragrantica Perfumes: Ratings, Notes, Votes & More"
- **Autor:** ledecanteur (Kaggle): <https://www.kaggle.com/datasets/ledecanteur/fragrantica-perfumes>
- **Fuente original:** [Fragrantica](https://www.fragrantica.com)
- **Licencia:** [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)

**Cambios realizados:**
- se filtró el catálogo (perfumes con ≥ 500 votos, o de 2020 en adelante con ≥ 200, y con acordes);
- se conservaron solo id, nombre, marca y año;
- se calcularon vectores de acordes y notas ponderados (IDF) y campos de contexto agregados
  (fracciones de votos de temporada y momento, intensidad, popularidad).

No se incluyen descripciones, imágenes ni textos de Fragrantica.

Estos datos derivados se distribuyen bajo la **misma licencia CC BY-NC-SA 4.0** (uso no
comercial, con atribución y compartir igual). La licencia MIT del repositorio cubre **solo el
código**, no estos datos. Proyecto independiente, sin afiliación con Fragrantica ni con Kaggle.
Los datos se ofrecen tal cual, sin garantías.
