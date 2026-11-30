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
