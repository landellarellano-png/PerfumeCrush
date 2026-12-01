# API de `motor.js`

Motor de recomendación de PerfumeCrush para el navegador: un módulo ES sin dependencias ni
paso de build. Reproduce **exactamente** la referencia Python
(`ml/src/perfumecrush/web_referencia.py`), y lo comprueban los golden tests (`npm test`).

**Rendimiento** (Node 26, portátil Intel; en un móvil, del orden de 2–5× más lento):

| Operación | Tiempo |
|---|---|
| Crear el motor (sin contar la descarga) | ~25 ms |
| `cuestionario()` | ~5 ms (p95 6 ms) |
| `parecidos()` | ~2.6 ms |
| `buscar()` | ~0.6 ms |

---

## Carga

**Recomendado: en dos fases.** El buscador funciona con `catalogo.json`, que pesa unos 135 KB con
brotli. `modelo.bin` pesa unos 1.3 MB y solo hace falta para recomendar. Se pide **después**
del catálogo para no repartir el ancho de banda. Medido con 4G lenta (1.6 Mbps, 150 ms), el
buscador queda listo a los ~2.0 s, frente a 8.1 s si se espera a todo.

```js
import { cargarEnDosFases } from "./src/motor.js";
const { catalogo, motor } = cargarEnDosFases("./public/data/");
const cat = await catalogo;     // Catalogo: buscar(), generoSiHomonimo(), ficha()
const m = await motor;          // Motor: parecidos(), cuestionario() (y lo mismo que Catalogo)
```

**Otras formas de cargar:**
- `cargarCatalogo(base)`: solo el catálogo.
- `cargarMotor(base)`: espera a todo.
- `new Motor(manifest, arrayBuffer, catalogo)`: si ya tienes los archivos (lo usan los tests en
  Node). `catalogo` puede ser un `Catalogo` o el JSON tal cual.

**Errores:** cualquier fallo lanza `ErrorCarga`, con `archivo` (por ejemplo `"modelo.bin"`) y
`motivo` (`"sin conexión"`, `"error 500 del servidor"`, `"archivo dañado o incompleto"`,
`"archivo incompleto o de otra versión"`). En dos fases, si el modelo falla, el catálogo sigue
sirviendo y solo rechaza `motor`.

## `Catalogo` (fase 1, sin modelo)

| Método | Qué hace |
|---|---|
| `buscar(texto, k = 10)` | Autocompletar (ver abajo) |
| `generoSiHomonimo(id)` | `"femenino" \| "masculino" \| "unisex"` si hay otro perfume con la misma marca y nombre; si no, `null`. Sirve para distinguirlos en la interfaz (157 perfumes). |
| `ficha(fila)`, `fila(id)` | Uso interno |

El `Motor` expone también `buscar()` y `generoSiHomonimo()`, que delega en su catálogo.

| Propiedad | Qué es |
|---|---|
| `motor.version` | `{commit, sha256_catalogo, sha256_modelo}` de los artefactos |
| `motor.familias` | Las 13 familias, en el orden del cuestionario (nombres en español) |
| `motor.atribucion` | Texto de atribución **obligatorio** (CC BY-NC-SA 4.0): mostrarlo en el pie |

**Identificadores:** todo usa el **id de Fragrantica** del perfume (número), nunca la fila
interna.

---

## `motor.buscar(texto, k = 10)` → `Ficha[]`

Autocompletar. Devuelve los perfumes cuyo `"marca nombre"` contiene **todas** las palabras de
`texto`, sin distinguir mayúsculas ni acentos. Ordena por número de votos (más votados primero)
y, en empate, por orden del catálogo. Con un texto vacío devuelve `[]`.

```js
motor.buscar("dior sauv", 5)
// [{ id, nombre, marca, anio }, ...]
```

`Ficha = { id: number, nombre: string, marca: string, anio: number | null }`

---

## `motor.parecidos(id, { k = 10 } = {})` → `{ referencia, resultados, otras_versiones }`

"Parecidos a uno" con la regla de CLAUDE.md:

- **`resultados`:** los `k` perfumes más parecidos (coseno sobre acordes + notas, el modelo
  de Exp 3). Excluye el propio perfume y **toda su colección**, y admite como máximo
  **2 por colección**.
- **`otras_versiones`:** los demás perfumes de **su misma colección** ("otras versiones de
  esta línea"), del más al menos parecido. Está vacía si el perfume no tiene colección.
- **`referencia`:** el perfume consultado, con `coincidencias: null`.

Si el `id` no existe, lanza `Error("Perfume desconocido: …")`.

---

## `motor.cuestionario(respuestas, { k = 10 } = {})` → `{ resultados, secciones, sin_ancla }`

```js
motor.cuestionario({
  genero: "femenino",                    // "femenino" | "masculino" | "indiferente" (por defecto)
  familias_gustan: ["dulce / gourmand"], // 0–3 de motor.familias
  familias_rechazo: ["cuero / ahumada"], // 0–3
  temporadas: ["winter", "autumn"],      // subconjunto de winter, spring, summer, autumn
  momento: "night",                      // "day" | "night" | null (= ambos)
  intensidad: "intensa",                 // "suave" | "moderada" | "intensa" | null
  anclas: [12345],                       // 0–3 ids de perfumes que le gustan
})
```

- **Requisito:** al menos una familia o un ancla. Si no, lanza un `Error`. También lanza un
  `Error` con familias, temporadas, momento, intensidad o ids desconocidos.
- **`resultados`:** top `k` con los pesos finales (Exp 5a/5b). Aplica:
  - filtro duro de género;
  - filtro duro de acordes rechazados con strength ≥ 50, y penalización suave por debajo;
  - términos de contexto y calidad;
  - exclusión de las anclas y de **sus colecciones** (Exp 7);
  - máximo 2 por colección.
- **`secciones`:** `{ "Populares": Resultado[5], "Fuera del radar": Resultado[5] }`, sacadas del
  mismo ranking. El máximo de 2 por colección se aplica a las dos secciones juntas (Exp 6).
- **`sin_ancla`:** `true` si no se dio ningún perfume de referencia. La interfaz debe mostrar
  entonces el aviso de ARCHITECTURE.md §5, porque sin ancla el modelo acierta mucho menos.

---

## `motor.notasCaracteristicas(id, n = 3)` → `string[]`

Las `n` notas con más peso en el vector del perfume (weight/100 × IDF, normalizado): muy
presentes y poco comunes. Nombres originales en inglés, como en `coincidencias`. Desempate por
índice de nota. Solo es de interfaz: no forma parte de los golden ni del contrato con Python.
La interfaz la usa en el "porqué" del cuestionario cuando no hay notas compartidas con un
ancla, para que cada tarjeta diga algo propio.

---

## `Resultado`

```js
{
  id, nombre, marca, anio,                 // como Ficha
  familia_dominante: "amaderada" | null,   // familia de su acorde más fuerte (null si no está mapeado)
  seccion: "Populares" | "Fuera del radar" | null,  // por tercil de votos; null = tercio medio
  etiquetas: {
    marca_conocida: "Marca conocida, pocas reseñas" | null,
    temporada: "Votado para invierno y otoño" | null,
  },
  coincidencias: {                         // null en parecidos().referencia
    acordes: { compartidos: ["vainilla", "ámbar", ...], n_compartidos: 3, total_referencia: 8 },
    notas:   { compartidos: ["Tonka Bean", ...],         n_compartidos: 2, total_referencia: 12 },
  },
}
```

### Cómo se calculan los campos

- **`seccion`:** tercio de votos (`people`) del catálogo. Tercio alto → "Populares"
  (≥ 1,167 votos); tercio bajo → "Fuera del radar" (< 562); tercio medio → `null`.
- **`etiquetas.marca_conocida`:** solo en el tercio bajo, y si la marca está entre las 100
  con más votos totales del catálogo.
- **`etiquetas.temporada`:** temporadas con **≥ 30 %** de los votos de temporada del perfume,
  como máximo 2, de más a menos votada. Usa aritmética entera, así que no hay redondeos.
- **`coincidencias`:** acordes y notas del perfume que también están en la **referencia**.
  - **En `parecidos()`**, la referencia es el perfume consultado.
  - **En `cuestionario()`**, la referencia de acordes es la unión de los acordes de las
    anclas y de los acordes que definen las familias elegidas. La referencia de notas son
    las notas de las anclas: las familias no definen notas, así que sin ancla
    `notas.total_referencia` es 0.
  - **Orden:** por contribución a la similitud (peso en la referencia × peso en el perfume),
    de mayor a menor.
  - **Idioma:** los acordes van en español; las notas, con su nombre original en inglés. La
    interfaz traduce las 150 más frecuentes con `notaEs()` (`src/notas_es.js`); el motor no.
  - **Para la interfaz:** sirve para el "porqué", por ejemplo "Comparte: vainilla, ámbar ·
    3 de 8 acordes". **No** mostrar porcentajes de "match" (CLAUDE.md).

---

## Garantías y contrato con Python

- **Desempate:** siempre por menor índice de fila del catálogo, en Python y en JS.
- **Golden tests** (`web/tests/golden.json`, generado por `ml/scripts/build_artifacts.py`):
  - **666 casos:** 300 perfiles simulados, 22 bordes hechos a mano y 12 casi-empates reales
    (< 1e-6) del cuestionario; 300 consultas aleatorias, 5 bordes y 27 casi-empates
    (7 reales + 20 empates exactos de vectores duplicados) de parecidos.
  - `npm test` exige el 100 % y que la versión del golden coincida con la del `manifest.json`.
- **Si cambia el modelo en Python:** ejecutar `build_artifacts.py` (desde `ml/`) y `npm test`
  (desde `web/`). Si algo falla, **no se despliega**.
