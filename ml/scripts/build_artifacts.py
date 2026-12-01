# %% [markdown]
# # Artefactos para servir PerfumeCrush (contrato mínimo de datos del runtime)
# Genera en ../web/public/data/ (se sirven) y ../web/tests/ (golden, no se sirve):
#   modelo.bin + manifest.json : arrays numéricos (little-endian) que necesita la puntuación
#   catalogo.json              : textos para mostrar y autocompletar
#   golden.json                : perfiles con resultados esperados del código Python de referencia
# Son datos DERIVADOS (CC BY-NC-SA 4.0). Se versionan por decisión explícita (CLAUDE.md).

# %%
import hashlib
import json
import subprocess

import numpy as np

from perfumecrush.cuestionario import (FAMILIAS, MAX_POR_COLECCION, N_MARCAS_CONOCIDAS,
                                       OBJETIVO_INTENSIDAD, PESOS_AJUSTADOS, SECCIONES,
                                       TEMPORADAS, UMBRAL_RECHAZO_DURO,
                                       RecomendadorCuestionario)
from perfumecrush.evaluacion import (RAIZ, RUTA_CATALOGO, cargar_catalogo,
                                     construir_verdad, representacion_final)
from perfumecrush.simulador import generar_perfiles

SALIDA = RAIZ.parent / "web" / "public" / "data"
SALIDA_TESTS = RAIZ.parent / "web" / "tests"
SALIDA.mkdir(parents=True, exist_ok=True)
SALIDA_TESTS.mkdir(parents=True, exist_ok=True)
N_GOLDEN_POR_CONDICION = 75
N_GOLDEN_PARECIDOS = 300

df, id_a_fila = cargar_catalogo()
AB, X1b, acordes = representacion_final(df)
rec = RecomendadorCuestionario(df, AB, X1b, acordes)
n, d = AB.shape
print(f"Perfumes: {n} | dimensiones: {d} ({len(acordes)} acordes + {d - len(acordes)} notas)")

# %%
# Vectores AB en formato disperso CSR: solo ~17 valores distintos de 0 por perfume
nz_filas, nz_cols = np.nonzero(AB)
ab_indptr = np.zeros(n + 1, dtype=np.uint32)
np.add.at(ab_indptr, nz_filas + 1, 1)
ab_indptr = np.cumsum(ab_indptr, dtype=np.uint32)
ab_indices = nz_cols.astype(np.uint16)
ab_data = AB[nz_filas, nz_cols].astype(np.float32)

# Fuerza de los acordes (strength 0–100) para el filtro de rechazo, también CSR
a_filas, a_cols = np.nonzero(X1b)
acc_indptr = np.zeros(n + 1, dtype=np.uint32)
np.add.at(acc_indptr, a_filas + 1, 1)
acc_indptr = np.cumsum(acc_indptr, dtype=np.uint32)
acc_indices = a_cols.astype(np.uint8)
acc_strength = np.rint(X1b[a_filas, a_cols] * 100).astype(np.uint8)
assert np.allclose(acc_strength / 100, X1b[a_filas, a_cols])

# Colección como entero (las nulas ya son únicas por perfume)
_, coleccion_id = np.unique(rec.coleccion, return_inverse=True)
genero = np.array([{"female": 0, "male": 1, "unisex": 2}[g] for g in rec.genero], dtype=np.uint8)
familias = list(FAMILIAS)

arrays = {
    "ab_indptr": ab_indptr, "ab_indices": ab_indices, "ab_data": ab_data,
    "acc_indptr": acc_indptr, "acc_indices": acc_indices, "acc_strength": acc_strength,
    "prototipos": np.stack([rec.prototipos[F] for F in familias]).astype(np.float32),
    "frac_temporada": rec.frac_temporada.astype(np.float32),
    "frac_momento": rec.frac_momento.astype(np.float32),
    "sillage_norm": rec.sillage_norm.astype(np.float32),
    "calidad": rec.calidad.astype(np.float32),
    "genero": genero,
    "coleccion": coleccion_id.astype(np.uint32),
    "nivel_popularidad": rec.nivel_popularidad.astype(np.uint8),
    "marca_conocida": rec.marca_conocida.astype(np.uint8),
    "people": df["people"].to_numpy().astype(np.uint32),
}

# %%
# Un solo binario con offsets alineados a 4 bytes + manifest que lo describe
manifest_arrays, partes, offset = {}, [], 0
for nombre, arr in arrays.items():
    arr = np.ascontiguousarray(arr)
    b = arr.astype(arr.dtype.newbyteorder("<")).tobytes()
    manifest_arrays[nombre] = {"dtype": arr.dtype.name, "shape": list(arr.shape),
                               "offset": offset, "nbytes": len(b)}
    pad = (-len(b)) % 4
    partes.append(b + b"\0" * pad)
    offset += len(b) + pad
binario = b"".join(partes)
(SALIDA / "modelo.bin").write_bytes(binario)

commit = subprocess.run(["git", "rev-parse", "--short", "HEAD"], capture_output=True,
                        text=True, cwd=RAIZ).stdout.strip()
manifest = {
    "version": {"commit": commit,
                "sha256_catalogo": hashlib.sha256(RUTA_CATALOGO.read_bytes()).hexdigest()[:16],
                "sha256_modelo": hashlib.sha256(binario).hexdigest()[:16]},
    "n": n, "d": d, "n_acordes": len(acordes),
    "acordes": acordes, "familias": familias,
    "familia_columnas": [[acordes.index(a) for a in FAMILIAS[F]] for F in familias],
    "temporadas": TEMPORADAS, "momentos": ["day", "night"], "generos": ["female", "male", "unisex"],
    "objetivo_intensidad": OBJETIVO_INTENSIDAD, "umbral_rechazo_duro": UMBRAL_RECHAZO_DURO,
    "max_por_coleccion": MAX_POR_COLECCION, "pesos": PESOS_AJUSTADOS,
    "secciones": SECCIONES, "n_marcas_conocidas": N_MARCAS_CONOCIDAS,
    "atribucion": ("Datos: 'Fragrantica Perfumes: Ratings, Notes, Votes & More' (Kaggle, ledecanteur), "
                   "de Fragrantica. CC BY-NC-SA 4.0. Datos derivados y filtrados."),
    "arrays": manifest_arrays,
}
(SALIDA / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False), encoding="utf-8")

# %%
# Catálogo de textos (mostrar + autocompletar), columnar para que pese menos
catalogo = {
    "id": df["id"].tolist(),
    "nombre": df["name"].tolist(),
    "marca": df["brand"].tolist(),
    "anio": [None if np.isnan(y) else int(y) for y in df["year"]],
    "coleccion": [None if c is None or (isinstance(c, float) and np.isnan(c)) else c
                  for c in df["collection"]],
}
(SALIDA / "catalogo.json").write_text(json.dumps(catalogo, ensure_ascii=False,
                                                 separators=(",", ":")), encoding="utf-8")

# %%
# Golden tests: perfiles + salida esperada del código Python de REFERENCIA
verdad = construir_verdad(df, id_a_fila)
split = json.loads((RAIZ / "data" / "split_cuestionario.json").read_text(encoding="utf-8"))
ajuste = [int(id_a_fila[i]) for i in split["ajuste"]]
casos = []
for escenario in ["A", "B"]:
    for ruido in [0, 1]:
        perfiles, _ = generar_perfiles(rec, verdad, ajuste[:N_GOLDEN_POR_CONDICION],
                                       escenario, ruido, semilla=7)
        for t, resp, _, _ in perfiles:
            casos.append({"tipo": "cuestionario", "resp": resp,
                          "top10": rec.recomendar(resp, 10, PESOS_AJUSTADOS),
                          "secciones": rec.recomendar_por_secciones(resp, 5, PESOS_AJUSTADOS)})
# "Parecidos a uno" (modelo de Exp 3): top 10 por coseno sin el propio perfume
rng = np.random.default_rng(7)
for f in rng.choice(n, size=N_GOLDEN_PARECIDOS, replace=False):
    sims = AB @ AB[f]
    sims[f] = -np.inf
    casos.append({"tipo": "parecidos", "fila": int(f),
                  "top10": [int(x) for x in np.argsort(-sims, kind="stable")[:10]]})
(SALIDA_TESTS / "golden.json").write_text(json.dumps({"version": manifest["version"], "casos": casos},
                                               ensure_ascii=False), encoding="utf-8")

print(f"nnz AB: {len(ab_data)} ({len(ab_data) / n:.1f} por perfume) | nnz acordes: {len(acc_strength)}")
for f in sorted(SALIDA.iterdir()):
    print(f"  {f.name}: {f.stat().st_size / 1024:.0f} KB")
print(f"Golden: {sum(c['tipo'] == 'cuestionario' for c in casos)} cuestionario, "
      f"{sum(c['tipo'] == 'parecidos' for c in casos)} parecidos")
