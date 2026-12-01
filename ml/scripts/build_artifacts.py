# %% [markdown]
# # Artefactos de la web + golden tests
# Genera:
#   ../web/public/data/modelo.bin + manifest.json : arrays que usa web/src/motor.js
#   ../web/public/data/catalogo.json              : textos para mostrar y autocompletar
#   ../web/tests/golden.json                      : entradas + salidas esperadas (referencia Python)
# Son datos DERIVADOS (CC BY-NC-SA 4.0). Se versionan por decisión explícita (CLAUDE.md).
# Determinista: dos ejecuciones en el mismo commit producen los mismos bytes.

# %%
import hashlib
import json
import subprocess
import time

import numpy as np

from perfumecrush.cuestionario import (FAMILIAS, MAX_POR_COLECCION, N_MARCAS_CONOCIDAS,
                                       OBJETIVO_INTENSIDAD, PESOS_AJUSTADOS, SECCIONES,
                                       TEMPORADAS, UMBRAL_RECHAZO_DURO,
                                       ETIQUETA_MARCA_CONOCIDA)
from perfumecrush.evaluacion import (RAIZ, RUTA_CATALOGO, cargar_catalogo,
                                     construir_verdad, representacion_final)
from perfumecrush.simulador import generar_perfiles
from perfumecrush.web_referencia import (CLAVE_A_SECCION, K, K_SECCION,
                                         MAX_TEMPORADAS_ETIQUETA, NIVEL_A_SECCION,
                                         PCT_ETIQUETA_TEMPORADA, TEMPORADAS_ES,
                                         ReferenciaWeb)

SALIDA = RAIZ.parent / "web" / "public" / "data"
SALIDA_TESTS = RAIZ.parent / "web" / "tests"
SALIDA.mkdir(parents=True, exist_ok=True)
SALIDA_TESTS.mkdir(parents=True, exist_ok=True)

N_GOLDEN_POR_CONDICION = 75     # perfiles simulados por escenario (4 escenarios)
N_GOLDEN_PARECIDOS = 300        # consultas aleatorias de "parecidos a uno"
UMBRAL_CASI_EMPATE = 1e-6
MAX_CASI_EMPATES = 40           # por tipo

inicio = time.time()
df, id_a_fila = cargar_catalogo()
AB, X1b, acordes = representacion_final(df)
web = ReferenciaWeb(df, AB, X1b, acordes)
rec = web.rec
n, d = AB.shape
ids = df["id"].to_numpy()
print(f"Perfumes: {n} | dimensiones: {d} ({len(acordes)} acordes + {d - len(acordes)} notas)")


# %%
def csr(M, dtype_idx, dtype_val, escala=None):
    filas, cols = np.nonzero(M)
    indptr = np.zeros(M.shape[0] + 1, dtype=np.uint32)
    np.add.at(indptr, filas + 1, 1)
    vals = M[filas, cols]
    if escala is not None:
        vals = np.rint(vals * escala)
    return np.cumsum(indptr, dtype=np.uint32), cols.astype(dtype_idx), vals.astype(dtype_val)


ab_indptr, ab_indices, ab_data = csr(AB, np.uint16, np.float32)
acc_indptr, acc_indices, acc_strength = csr(X1b, np.uint8, np.uint8, escala=100)
assert np.allclose(acc_strength / 100, X1b[np.nonzero(X1b)])

familias = list(FAMILIAS)
_, coleccion_id = np.unique(rec.coleccion, return_inverse=True)
genero = np.array([{"female": 0, "male": 1, "unisex": 2}[g] for g in rec.genero], dtype=np.uint8)
familia_dom = np.array([255 if F is None else familias.index(F) for F in rec.familia_dominante],
                       dtype=np.uint8)

arrays = {
    "ab_indptr": ab_indptr, "ab_indices": ab_indices, "ab_data": ab_data,
    "acc_indptr": acc_indptr, "acc_indices": acc_indices, "acc_strength": acc_strength,
    "prototipos": np.stack([rec.prototipos[F] for F in familias]).astype(np.float32),
    "frac_temporada": rec.frac_temporada.astype(np.float32),
    "frac_momento": rec.frac_momento.astype(np.float32),
    "sillage_norm": rec.sillage_norm.astype(np.float32),
    "calidad": rec.calidad.astype(np.float32),
    "votos_temporada": web.votos_temporada.astype(np.uint32),
    "genero": genero,
    "coleccion": coleccion_id.astype(np.uint32),
    "nivel_popularidad": rec.nivel_popularidad.astype(np.uint8),
    "marca_conocida": rec.marca_conocida.astype(np.uint8),
    "familia_dominante": familia_dom,
    "people": df["people"].to_numpy().astype(np.uint32),
}

# %%
# Un binario con offsets alineados a 4 bytes + manifest que lo describe
manifest_arrays, partes, offset = {}, [], 0
for nombre, arr in arrays.items():
    b = np.ascontiguousarray(arr).astype(arr.dtype.newbyteorder("<")).tobytes()
    manifest_arrays[nombre] = {"dtype": arr.dtype.name, "shape": list(arr.shape),
                               "offset": offset, "nbytes": len(b)}
    pad = (-len(b)) % 4
    partes.append(b + b"\0" * pad)
    offset += len(b) + pad
binario = b"".join(partes)

commit = subprocess.run(["git", "rev-parse", "--short", "HEAD"], capture_output=True,
                        text=True, cwd=RAIZ).stdout.strip()
version = {"commit": commit,
           "sha256_catalogo": hashlib.sha256(RUTA_CATALOGO.read_bytes()).hexdigest()[:16],
           "sha256_modelo": hashlib.sha256(binario).hexdigest()[:16]}
manifest = {
    "version": version,
    "n": n, "d": d, "n_acordes": len(acordes),
    "acordes": acordes, "acordes_es": web.acordes_es, "notas": web.notas,
    "familias": familias,
    "familia_columnas": [[int(c) for c in rec.cols_familia[F]] for F in familias],
    "temporadas": TEMPORADAS, "temporadas_es": [TEMPORADAS_ES[t] for t in TEMPORADAS],
    "momentos": ["day", "night"], "generos": ["female", "male", "unisex"],
    "objetivo_intensidad": OBJETIVO_INTENSIDAD, "umbral_rechazo_duro": UMBRAL_RECHAZO_DURO,
    "max_por_coleccion": MAX_POR_COLECCION, "pesos": PESOS_AJUSTADOS,
    "k": K, "k_seccion": K_SECCION,
    "secciones": {CLAVE_A_SECCION[s]: nivel for s, nivel in SECCIONES.items()},
    "nivel_a_seccion": {str(k): v for k, v in NIVEL_A_SECCION.items()},
    "etiqueta_marca_conocida": ETIQUETA_MARCA_CONOCIDA, "n_marcas_conocidas": N_MARCAS_CONOCIDAS,
    "etiqueta_temporada": {"pct_minimo": PCT_ETIQUETA_TEMPORADA,
                           "max_temporadas": MAX_TEMPORADAS_ETIQUETA},
    "atribucion": ("Datos: 'Fragrantica Perfumes: Ratings, Notes, Votes & More' (Kaggle, "
                   "ledecanteur, https://www.kaggle.com/datasets/ledecanteur/fragrantica-perfumes), "
                   "de Fragrantica (https://www.fragrantica.com). Licencia CC BY-NC-SA 4.0 "
                   "(https://creativecommons.org/licenses/by-nc-sa/4.0/). Datos derivados y filtrados; "
                   "uso no comercial. Ver LICENCIA-DATOS.md."),
    "arrays": manifest_arrays,
}

# El catálogo basta para el autocompletar (la web lo carga antes que modelo.bin):
# incluye los votos (orden de las sugerencias) y el género (distinguir homónimos)
catalogo = {
    "id": [int(i) for i in ids],
    "nombre": df["name"].tolist(),
    "marca": df["brand"].tolist(),
    "anio": [None if np.isnan(y) else int(y) for y in df["year"]],
    "people": [int(x) for x in arrays["people"]],
    "genero": [int(x) for x in genero],
}


# %%
# --------------------------------------------------------------- golden
def resp_ids(resp):
    """Respuesta con anclas como ids de Fragrantica (formato de la API web)."""
    return {**resp, "anclas": [int(ids[a]) for a in resp.get("anclas") or []]}


def fila_de(slug):
    return int(np.flatnonzero(df["slug"].to_numpy() == slug)[0])


def gap_minimo(score, valido, k):
    """Menor diferencia entre candidatos consecutivos hasta el que decide el top k
    (incluye al primero que quedaría fuera)."""
    orden = np.argsort(-score, kind="stable")
    orden = orden[valido[orden]]
    conteo, elegidos, fin = {}, 0, len(orden)
    for pos, f in enumerate(orden):
        c = rec.coleccion[f]
        if conteo.get(c, 0) < MAX_POR_COLECCION:
            conteo[c] = conteo.get(c, 0) + 1
            elegidos += 1
            if elegidos == k + 1:
                fin = pos + 1
                break
    vals = score[orden[:fin]]
    return float(np.min(vals[:-1] - vals[1:])) if fin > 1 else np.inf


casos_c, casos_p = [], []

# (a) Cuestionario: perfiles simulados (4 escenarios)
verdad = construir_verdad(df, id_a_fila)
split = json.loads((RAIZ / "data" / "split_cuestionario.json").read_text(encoding="utf-8"))
ajuste = [int(id_a_fila[i]) for i in split["ajuste"]]
for escenario in ["A", "B"]:
    for ruido in [0, 1]:
        perfiles, _ = generar_perfiles(rec, verdad, ajuste[:N_GOLDEN_POR_CONDICION],
                                       escenario, ruido, semilla=7)
        casos_c += [{"origen": f"simulado {escenario}{ruido}", "resp": resp_ids(r)}
                    for _, r, _, _ in perfiles]

# (b) Cuestionario: bordes hechos a mano
sauvage = int(ids[fila_de("Dior/Sauvage")])
base = {"genero": "indiferente", "familias_gustan": [], "familias_rechazo": [],
        "temporadas": [], "momento": None, "intensidad": None, "anclas": []}
bordes_c = [
    ("sin contexto", {**base, "familias_gustan": ["cítrica"]}),
    ("momento ambos", {**base, "familias_gustan": ["floral"], "temporadas": ["spring"],
                       "intensidad": "suave"}),
    ("todas las temporadas", {**base, "familias_gustan": ["amaderada"], "temporadas": TEMPORADAS}),
    ("3 familias rechazadas", {**base, "genero": "femenino", "familias_gustan": ["floral"],
                               "familias_rechazo": ["amaderada", "dulce / gourmand",
                                                    "almizclada / polvosa"]}),
    ("rechazo amplio masculino", {**base, "genero": "masculino", "familias_gustan": ["cuero / ahumada"],
                                  "familias_rechazo": ["amaderada", "aromática", "especiada"],
                                  "intensidad": "intensa", "momento": "night"}),
    ("ancla Sauvage", {**base, "genero": "masculino", "anclas": [sauvage]}),
    ("ancla Sauvage + rechazo de su familia", {**base, "genero": "masculino", "anclas": [sauvage],
                                               "familias_gustan": ["cítrica"],
                                               "familias_rechazo": ["aromática"]}),
    ("2 anclas sin familias", {**base, "anclas": [int(ids[fila_de("Dior/Sauvage")]),
                                                  int(ids[fila_de("Chanel/Bleu-de-Chanel")])]
                               if (df["slug"] == "Chanel/Bleu-de-Chanel").any()
                               else [sauvage]}),
    ("3 familias + contexto completo", {**base, "genero": "femenino",
                                        "familias_gustan": ["dulce / gourmand", "floral blanca", "frutal"],
                                        "familias_rechazo": ["cuero / ahumada"],
                                        "temporadas": ["winter", "autumn"], "momento": "night",
                                        "intensidad": "intensa"}),
] + [(f"familia sola: {F}", {**base, "familias_gustan": [F]}) for F in familias]
casos_c += [{"origen": f"borde: {nombre}", "resp": r} for nombre, r in bordes_c]

# (c) Cuestionario: casi-empates (< 1e-6) buscados en muchos perfiles simulados
encontrados_c = 0
for escenario in ["A", "B"]:
    for ruido in [0, 1]:
        perfiles, _ = generar_perfiles(rec, verdad, ajuste, escenario, ruido, semilla=11)
        for _, r, _, _ in perfiles:
            if encontrados_c >= MAX_CASI_EMPATES:
                break
            score = rec.puntuar(r, PESOS_AJUSTADOS)
            g = gap_minimo(score, np.isfinite(score), K)
            if g < UMBRAL_CASI_EMPATE:
                casos_c.append({"origen": f"casi-empate (gap {g:.1e})", "resp": resp_ids(r)})
                encontrados_c += 1

# (d) Parecidos: aleatorios + bordes + casi-empates en TODO el catálogo
rng = np.random.default_rng(7)
casos_p += [{"origen": "aleatorio", "id": int(ids[f])}
            for f in rng.choice(n, size=N_GOLDEN_PARECIDOS, replace=False)]
tam_col = {c: int(v) for c, v in zip(*np.unique(rec.coleccion, return_counts=True))}
f_col_grande = int(max(range(n), key=lambda f: (tam_col[rec.coleccion[f]], -f)))
f_sin_col = int(np.flatnonzero(df["collection"].isna().to_numpy())[0])
f_min_dims = int(np.argmin(np.diff(ab_indptr)))
casos_p += [{"origen": "borde: Sauvage (colección de 7)", "id": sauvage},
            {"origen": "borde: colección más grande", "id": int(ids[f_col_grande])},
            {"origen": "borde: sin colección", "id": int(ids[f_sin_col])},
            {"origen": "borde: menos dimensiones", "id": int(ids[f_min_dims])},
            {"origen": "borde: vector duplicado (Molecule 01)",
             "id": int(ids[fila_de("Escentric-Molecules/Molecule-01")])}]
gaps_p = []
for f in range(n):
    s = web.similitudes(f)
    valido = np.ones(n, dtype=bool)
    valido[f] = False
    valido &= rec.coleccion != rec.coleccion[f]
    gaps_p.append(gap_minimo(s, valido, K))
gaps_p = np.array(gaps_p)
# Todos los casi-empates no exactos (prueban la precisión numérica) y hasta
# MAX_EMPATES_EXACTOS empates exactos (vectores duplicados: prueban el desempate)
MAX_EMPATES_EXACTOS = 20
no_exactos = np.flatnonzero((gaps_p > 0) & (gaps_p < UMBRAL_CASI_EMPATE))
exactos = np.flatnonzero(gaps_p == 0)[:MAX_EMPATES_EXACTOS]
for f in sorted(np.concatenate([no_exactos, exactos])):
    casos_p.append({"origen": f"casi-empate (gap {gaps_p[f]:.1e})", "id": int(ids[f])})
encontrados_p = len(no_exactos) + len(exactos)

# Resultados esperados (referencia Python)
for c in casos_c:
    c["esperado"] = web.cuestionario(c["resp"])
for c in casos_p:
    c["esperado"] = web.parecidos(c["id"])
golden = {"version": version, "cuestionario": casos_c, "parecidos": casos_p}


# %%
def escribir_json(ruta, obj):
    ruta.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


(SALIDA / "modelo.bin").write_bytes(binario)
escribir_json(SALIDA / "manifest.json", manifest)
escribir_json(SALIDA / "catalogo.json", catalogo)
escribir_json(SALIDA_TESTS / "golden.json", golden)

print(f"nnz AB: {len(ab_data)} | nnz acordes: {len(acc_strength)}")
print(f"Golden cuestionario: {len(casos_c)} ({len(bordes_c)} bordes, {encontrados_c} casi-empates)")
print(f"Golden parecidos: {len(casos_p)} (5 bordes, {encontrados_p} casi-empates: "
      f"{len(no_exactos)} no exactos + {len(exactos)} exactos; "
      f"{int((gaps_p < UMBRAL_CASI_EMPATE).sum())} perfumes del catálogo con casi-empate, "
      f"{int((gaps_p == 0).sum())} con empate exacto)")
for ruta in [SALIDA / "modelo.bin", SALIDA / "manifest.json", SALIDA / "catalogo.json",
             SALIDA_TESTS / "golden.json"]:
    print(f"  {ruta.name}: {ruta.stat().st_size / 1024:.0f} KB  "
          f"sha256 {hashlib.sha256(ruta.read_bytes()).hexdigest()[:16]}")
print(f"Tiempo: {time.time() - inicio:.0f} s")
