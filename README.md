# PerfumeCrush

Encuentra perfumes parecidos a uno que te encanta, o recibe sugerencias respondiendo unas
preguntas. Es gratis, sin registro ni anuncios, y está pensada para usarse desde el celular.
<!-- Al desplegar: añadir aquí el enlace público al sitio -->

## Cómo usarla

### Parecidos a uno (página de inicio)

1. Escribe en el buscador el nombre o la marca de un perfume y elígelo de la lista.
2. Verás tu perfume arriba y, debajo, sus 10 parecidos. Cada tarjeta dice **por qué se
   parece**: los acordes y las notas que comparten, como etiquetas.
3. Pulsa **"Ver parecidos a este"** en cualquier tarjeta para seguir explorando desde ahí.
4. Las demás versiones de tu perfume (EDP, intensos, ediciones especiales…) no se mezclan
   con los parecidos: aparecen aparte, en un desplegable al final.
5. **"Afinar con unas preguntas"** te lleva al cuestionario partiendo de ese perfume.

### Unas preguntas (cuestionario)

Una pregunta por pantalla, con una barra que muestra cuánto falta:

1. Perfumes que ya te gustan (opcional, hasta 3).
2. Qué perfumes buscas: femeninos, masculinos o te da igual (los unisex siempre se incluyen).
3. Familias que te gustan (hasta 3).
4. Familias que prefieres evitar (opcional).
5. Cuándo lo usarías: temporada y momento del día.
6. Intensidad.

Las preguntas opcionales tienen botón **"Omitir"** y con **"Atrás"** no pierdes lo que
respondiste. Al final verás dos grupos de sugerencias: **Populares** y **Fuera del radar**
(perfumes menos votados, no peores). Desde el resumen de tus respuestas puedes **cambiar**
cualquiera o **repetir el cuestionario** sin empezar de cero.

> **Consejo:** si das al menos un perfume que te guste, las sugerencias mejoran mucho.

### Cómo funciona

Explica en palabras sencillas cómo se comparan los perfumes, qué tan bien funciona y qué no
sabe hacer. Quien quiera más detalle tiene la pestaña **"Detalle técnico"**.

### Modo claro y oscuro

La página abre en modo claro. El botón de arriba a la derecha cambia a oscuro, y tu elección
se recuerda la próxima vez.

## Antes de comprar

- PerfumeCrush **compara descripciones, no huele**: dos perfumes descritos igual pueden oler
  distinto en tu piel. Huele siempre antes de comprar.
- Solo incluye perfumes con bastantes votos en Fragrantica, así que puede faltar el tuyo.

## Para quien revisa el proyecto

- **Método, resultados, evaluación y límites:** [EXPERIMENTS.md](EXPERIMENTS.md). Empieza por
  el resumen del inicio; después viene el registro de cada experimento, incluidos los fallidos.
- **Estructura:** `ml/` contiene el modelo en Python (la fuente de verdad) y `web/` el sitio
  estático que usa los datos que genera `ml/`.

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
