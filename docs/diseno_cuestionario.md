# Propuesta: recomendador del cuestionario (borrador, sin implementar)

Estado: **pendiente de confirmación.** Nada de esto está implementado.

Base: el espacio validado en Exp 3 — vector por perfume `AB = [acordes IDF (1b), β·notas IDF]`
normalizado, β = 1.0 (hit rate@10 = 0.502 en prueba para "parecidos a uno").
La idea es reutilizar ese mismo espacio: el cuestionario construye un **vector de usuario**
en él y luego se ajusta el ranking con términos de contexto y penalizaciones.

---

## 1. Preguntas del cuestionario

| # | Pregunta | Respuesta | Campo del catálogo que usa |
|---|---|---|---|
| 1 | ¿Para quién? | femenino / masculino / indiferente | `gender` (female 4,292, male 1,943, unisex 4,909) |
| 2 | Familias que te gustan (1–3) | lista de familias (ver §2) | acordes |
| 3 | Familias que NO te gustan (0–3) | lista de familias | acordes |
| 4 | ¿En qué temporada lo usarías? (multi) | invierno / primavera / verano / otoño / todas | `seasons` (votos) |
| 5 | ¿Día o noche? | día / noche / ambos | `daypart` (votos) |
| 6 | Intensidad | suave / moderada / intensa | `sillage.average` (1.1–3.9) |
| 7 | *(opcional)* Perfumes que te gustan (0–3) | búsqueda por nombre | vector `AB` del perfume |

Sin presupuesto ni precio: el catálogo no tiene ese dato.

## 2. Familias → acordes

Los 70 acordes con df ≥ 5 son demasiados para una persona. Propuesta de 13 familias:

| Familia | Acordes |
|---|---|
| Cítrica | citrus |
| Fresca / acuática | fresh, aquatic, marine, ozonic, salty, mineral |
| Verde / herbal | green, herbal, mossy, conifer, terpenic, camphor |
| Aromática | aromatic, lavender, fresh spicy, anis |
| Floral | floral, rose, violet, iris, yellow floral |
| Floral blanca | white floral, tuberose |
| Frutal | fruity, tropical, cherry, coconut |
| Dulce / gourmand | sweet, vanilla, caramel, honey, cacao, chocolate, coffee, almond, nutty, lactonic, gourmand |
| Especiada | warm spicy, soft spicy, cinnamon |
| Ámbar / oriental | amber, balsamic, beeswax |
| Amaderada | woody, oud, patchouli, earthy |
| Cuero / ahumada | leather, smoky, tobacco, animalic |
| Almizclada / polvosa | musky, powdery, aldehydic, soapy |

Sin familia (solo viven en el vector, no se preguntan): bebidas (rum, whiskey, wine, vodka,
Champagne, alcohol, coca-cola), metallic, savory, sour, bitter, cannabis, sand.

## 3. Vector de usuario

**Prototipo de familia** `P_F`: la media de los vectores `AB` de los perfumes cuyo acorde
dominante (mayor strength) pertenece a la familia F, normalizada. Así "cítrica" no es un
vector artificial con un solo 1, sino "cómo es un perfume cítrico típico" en el mismo espacio
(incluye los acordes y notas que suelen acompañar al cítrico). No usa ningún voto de
`reminds_me_of`.

```
u = normalizar( w_fam · media(P_F para F elegidas)  +  w_anc · media(AB de perfumes ancla) )
```

- Pesos iniciales: `w_fam = 1`, `w_anc = 1` (si no hay anclas, solo familias).
- Las anclas se excluyen de los resultados.
- Similitud base: `sim(p) = cos(u, AB_p)`.

## 4. Puntuación final

```
score(p) = sim(p) + λ_ctx · ctx(p) − λ_rej · rej(p) + λ_q · q(p)
```

Todos los términos están en [0, 1].

**Contexto** `ctx(p)` = media de los componentes que el usuario respondió:
- temporada: fracción de los votos `seasons` de p que caen en las temporadas elegidas;
- momento: fracción de los votos `daypart` en el momento elegido;
- intensidad: `1 − |sillage_norm(p) − objetivo|`, con `sillage_norm = (avg − 1)/3` y
  objetivo suave = 0.2, moderada = 0.5, intensa = 0.8.

**Rechazo** `rej(p)` = máximo `strength/100` de p entre los acordes de las familias rechazadas.
- Filtro duro: si algún acorde rechazado tiene strength ≥ 50, p se excluye.
- Por debajo de 50 solo penaliza (un toque leve de algo que no te gusta puede ser aceptable).

**Género** (filtro duro, no puntuación): femenino → excluye `gender = male`;
masculino → excluye `gender = female`; los unisex siempre entran; indiferente → sin filtro.

**Calidad** `q(p)`: rating bayesiano `(people·rating + m·C) / (people + m)`, reescalado a [0, 1]
(C = rating medio del catálogo, m = mediana de `people`). Solo desempata; riesgo de sesgo a lo
popular, por eso peso pequeño y se mide (§6).

**Post-proceso:** máximo 2 por colección (colección nula = su propia colección), según CLAUDE.md.
Decisión pendiente: ¿también un máximo por marca?

### Pesos iniciales y por qué

| Peso | Valor inicial | Razón |
|---|---|---|
| λ_ctx | 0.3 | Entre los 50 primeros candidatos el coseno suele diferir ~0.1; 0.3 permite reordenar candidatos parecidos, pero no que el contexto gane a la similitud. |
| λ_rej | 0.5 | Un acorde rechazado con strength 40 resta 0.2: hunde al perfume sin necesidad de filtro duro. |
| λ_q | 0.05 | Solo desempate. |

Son puntos de partida, no valores ajustados.

## 5. Evaluación con perfiles simulados

No hay respuestas reales de usuarios, así que se simulan a partir de perfumes con
verdad de campo conocida.

**Simulador.** Para un perfume objetivo `t` (con ≥ 3 relevantes de `reminds_me_of`):
- género: `gender` de t (unisex → "indiferente");
- familias que gustan: las familias de los acordes de t con strength ≥ 50 (máx. 3);
- familias rechazadas: 1–2 familias sin ningún acorde en t, sorteadas según su frecuencia;
- temporadas: las que tienen ≥ 25 % de los votos de t; momento: el de más votos;
- intensidad: el tercil de `sillage` de t;
- anclas: escenario A sin anclas; escenario B con 1 ancla = un relevante de t al azar
  (se quita de la verdad).

**Ruido.** Las personas responden de forma imprecisa. Nivel 0 = respuestas perfectas;
nivel 1 = se quita una familia elegida, se añade una al azar y con prob. 0.3 la temporada
es aleatoria. Se reporta en los dos niveles.

**Verdad de campo y métricas.** `G = {t} ∪ relevantes(t)`.
- hit rate@10 y recall@10 sobre G (lo comparable con lo anterior);
- recall@10 solo sobre relevantes(t) sin t: el perfil se construye con los acordes de t,
  así que encontrar a t es en parte circular; esta métrica lo controla;
- cumplimiento: % del top 10 con algún acorde rechazado ≥ 50 (debe ser 0) y con género
  excluido (debe ser 0);
- encaje de contexto: fracción media de votos de temporada del top 10;
- diversidad: marcas distintas en el top 10;
- sesgo a lo popular: mediana de `people` del top 10 frente a la del catálogo.

**Comparaciones** (bootstrap pareado, como hasta ahora):
popularidad filtrada por género · solo similitud (λ = 0) · modelo completo.

**Ajuste de pesos.** Rejilla pequeña sobre λ_ctx ∈ {0, 0.15, 0.3, 0.6},
λ_rej ∈ {0.25, 0.5, 1}, λ_q ∈ {0, 0.05, 0.1}; se elige por recall@10 sobre G con la
restricción de cumplimiento = 100 %.

**Qué perfumes se usan.** La prueba ya se consumió en Exp 3. Propuesta: subdividir los
2,453 de desarrollo en **ajuste (70 %)** y **validación (30 %)**, con semilla fija; pesos
elegidos en ajuste y validación usada una sola vez.

**Limitación.** Los perfiles simulados se derivan de perfumes, no de personas reales: miden
si el sistema es coherente con lo que se le pide, no si a la gente le gustan los resultados.
Más adelante convendría una prueba pequeña con personas reales (5–10) y una valoración
cualitativa.

## 6. Decisiones que necesitan confirmación

1. Las 13 familias y su asignación de acordes.
2. Prototipo de familia por centroide de perfumes (vs. vector manual de acordes).
3. Rechazo: filtro duro con strength ≥ 50 + penalización por debajo.
4. Género como filtro duro (vs. término suave usando `community_gender`).
5. Incluir o no el término de calidad `q(p)`.
6. Máximo por marca además del máximo por colección.
7. Subdividir desarrollo en ajuste/validación (vs. otra opción).

---

## 7. Presentación de resultados (añadido tras Exp 6)

Estado: **implementado** (`recomendar_por_secciones()` y `etiqueta()` en `cuestionario.py`;
demo en `scripts/demo_cuestionario.py`).

- Dos secciones de 5 a partir del mismo ranking, con máximo 2 por colección en el conjunto:
  - **Populares:** tercio más votado del catálogo (`people` ≥ 1,167).
  - **Fuera del radar:** tercio menos votado (`people` < 562). No se llama "nicho": incluye
    marcas masivas con pocos votos en Fragrantica (Zara, Avon, Bath & Body Works).
- Etiqueta **"Marca conocida, pocas reseñas"** en los perfumes de *Fuera del radar* cuya marca
  está entre las **100 marcas con más votos totales** del catálogo (≈ 11 % de las marcas,
  75 % de los votos). Afecta a ~39 % de los perfumes poco votados. El umbral es la constante
  `N_MARCAS_CONOCIDAS`.
- **Se excluye toda la colección de cada ancla** (ancla Sauvage → fuera Sauvage EDP, Elixir…).
  Exp 7: sin coste sobre los parecidos recomendables y algo más de diversidad de marcas.
- Coste medido en Exp 6 (ajuste): −0.0046 de recall frente al top 10 global; dentro de su
  tercio, *Fuera del radar* encuentra casi tantos parecidos como *Populares* (0.089 vs 0.103).
