# Registro de experimentos

Cada experimento: qué cambió, métricas, conclusión. Script: `scripts/evaluar_baselines.py`.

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
