# %% [markdown]
# # Exp 3: evaluación final en PRUEBA (una sola vez)
# Modelos congelados tal como se eligieron en desarrollo; nada se ajusta después.
# Uso: python scripts/exp03_prueba.py desarrollo   (verificación, debe reproducir Exp 0b/1b/2)
#      python scripts/exp03_prueba.py prueba       (evaluación final)

# %%
import sys

import numpy as np
import pandas as pd

from perfumecrush.evaluacion import (bootstrap_pareado, cargar_catalogo,
                                     cargar_split, construir_verdad,
                                     evaluar_por_perfume, idf_suavizado,
                                     matriz_acordes, matriz_notas,
                                     normalizar_filas, recomendador_coseno)

PARTE = sys.argv[1] if len(sys.argv) > 1 else "desarrollo"
assert PARTE in ("desarrollo", "prueba")
MIN_DF_ACORDES = 5
BETA = 1.0

df, id_a_fila = cargar_catalogo()
verdad = construir_verdad(df, id_a_fila)
filas = cargar_split(id_a_fila, PARTE)
assert all(f in verdad for f in filas)
print(f"Parte: {PARTE} ({len(filas)} perfumes)")
ids_catalogo = set(df["id"])

# %%
# Popularidad
orden_popular = np.argsort(-df["people"].to_numpy())


def popularidad(fila, k):
    return [c for c in orden_popular[:k + 1] if c != fila][:k]


# also_liked de Fragrantica
def also_liked(fila, k):
    pid = df.at[fila, "id"]
    return [int(id_a_fila[r["id"]]) for r in df.at[fila, "similar"]["also_liked"]
            if r["id"] in ids_catalogo and r["id"] != pid][:k]


# Acordes v0, acordes IDF 1b, acordes+notas beta=1.0
X, _ = matriz_acordes(df)
X1b = X[:, (X > 0).sum(axis=0) >= MIN_DF_ACORDES]
A = normalizar_filas(X1b * idf_suavizado(X1b))
M, _ = matriz_notas(df)
B = normalizar_filas(M * idf_suavizado(M))
AB = normalizar_filas(np.hstack([A, BETA * B]).astype(np.float32))

modelos = {
    "popularidad": popularidad,
    "also_liked (Fragrantica)": also_liked,
    "acordes v0": recomendador_coseno(normalizar_filas(X)),
    "acordes IDF (1b)": recomendador_coseno(A),
    "acordes+notas beta=1.0": recomendador_coseno(AB),
}

# %%
por = {n: evaluar_por_perfume(m, verdad, filas) for n, m in modelos.items()}
resultados = pd.DataFrame({n: p.mean() for n, p in por.items()}).T
print("\nResultados:")
print(resultados.round(4).to_string())

# %%
ref = por["acordes+notas beta=1.0"]
for n, p in por.items():
    if n == "acordes+notas beta=1.0":
        continue
    print(f"\nBootstrap pareado (acordes+notas) - ({n}):")
    print(bootstrap_pareado(p, ref).round(4).to_string())
