# %% [markdown]
# # Exp 2c: ampliar beta (peso de las notas) a {1.5, 2, 3}, comparado con beta = 1.0
# Solo desarrollo, evaluación estándar (todas las marcas), igual que Exp 2.
# Regla fijada ANTES de ver resultados: se elige el beta con mayor recall@10, pero
# solo se cambia de 1.0 si el bootstrap pareado contra 1.0 es significativo en recall.

# %%
import numpy as np
import pandas as pd

from perfumecrush.evaluacion import (bootstrap_pareado, cargar_catalogo,
                                     cargar_split, construir_verdad,
                                     evaluar_por_perfume, idf_suavizado,
                                     matriz_acordes, matriz_notas,
                                     normalizar_filas, recomendador_coseno)

MIN_DF_ACORDES = 5
BETA_REF = 1.0
BETAS = [1.0, 1.5, 2.0, 3.0]

df, id_a_fila = cargar_catalogo()
verdad = construir_verdad(df, id_a_fila)
dev = cargar_split(id_a_fila, "desarrollo")

X, _ = matriz_acordes(df)
X = X[:, (X > 0).sum(axis=0) >= MIN_DF_ACORDES]
A = normalizar_filas(X * idf_suavizado(X))
M, _ = matriz_notas(df)
B = normalizar_filas(M * idf_suavizado(M))

# %%
# Peso relativo de las notas en la similitud: beta^2 / (1 + beta^2)
por = {}
for beta in BETAS:
    AB = normalizar_filas(np.hstack([A, beta * B]).astype(np.float32))
    por[beta] = evaluar_por_perfume(recomendador_coseno(AB), verdad, dev)

resultados = pd.DataFrame({b: p.mean() for b, p in por.items()}).T
resultados.insert(0, "peso notas", [b**2 / (1 + b**2) for b in BETAS])
resultados.index.name = "beta"
print(f"Resultados sobre {len(dev)} perfumes de desarrollo:")
print(resultados.round(4).to_string())

# %%
for beta in BETAS:
    if beta == BETA_REF:
        continue
    print(f"\nBootstrap pareado beta={beta} - beta={BETA_REF}:")
    print(bootstrap_pareado(por[BETA_REF], por[beta]).round(4).to_string())

# %%
# Aplicamos la regla de elección
mejor = resultados["recall@10"].idxmax()
if mejor != BETA_REF:
    ic_inf = bootstrap_pareado(por[BETA_REF], por[mejor]).loc["recall@10", "IC95 inferior"]
    elegido = mejor if ic_inf > 0 else BETA_REF
else:
    elegido = BETA_REF
print(f"\nMayor recall: beta={mejor}. beta elegido según la regla: {elegido}")
