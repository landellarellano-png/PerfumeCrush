# %% [markdown]
# # Evaluación de líneas base: aleatorio, popularidad y acordes (coseno)
# Fase 1: carga del catálogo y matriz de acordes.

# %%
from pathlib import Path

import numpy as np
import pandas as pd

RAIZ = Path(__file__).resolve().parents[1]
RUTA_CATALOGO = RAIZ / "data" / "perfumes_final.jsonl"

# %%
# Cargamos el catálogo ya filtrado (~11,144 perfumes según CLAUDE.md)
df = pd.read_json(RUTA_CATALOGO, lines=True)
df = df.reset_index(drop=True)
print("Perfumes en catálogo:", len(df))
assert df["id"].is_unique, "Hay ids repetidos"

# Mapa id de Fragrantica -> fila en la matriz (lo usará el evaluador)
id_a_fila = pd.Series(df.index.values, index=df["id"].values)

# %%
# Vocabulario de acordes: cada acorde distinto será una columna
acordes = sorted({a["name"] for lista in df["accords"] for a in lista})
acorde_a_col = {nombre: j for j, nombre in enumerate(acordes)}
print("Acordes distintos:", len(acordes))

# %%
# Matriz X (perfumes x acordes) con strength/100  -> valores en [0, 1]
X = np.zeros((len(df), len(acordes)), dtype=np.float32)
for i, lista in enumerate(df["accords"]):
    for a in lista:
        X[i, acorde_a_col[a["name"]]] = a["strength"] / 100

# Normalizamos cada fila a norma 1: así coseno(a, b) = a · b
normas = np.linalg.norm(X, axis=1, keepdims=True)
X_norm = X / normas

print("Forma de X:", X.shape)
print("Acordes por perfume (media):", round((X > 0).sum(axis=1).mean(), 1))
print("Densidad de la matriz:", round((X > 0).mean() * 100, 2), "%")

# %%
# Comprobación rápida: vecinos de un perfume conocido
def vecinos_acordes(fila, k=10):
    """Devuelve las k filas más parecidas por coseno (excluye la propia)."""
    sims = X_norm @ X_norm[fila]
    sims[fila] = -np.inf
    top = np.argpartition(-sims, k)[:k]
    return top[np.argsort(-sims[top])], sims


fila_ej = int(df.index[df["slug"] == "Givenchy/Amarige"][0])
top, sims = vecinos_acordes(fila_ej)
print("\nVecinos por acordes de", df.loc[fila_ej, "slug"])
print(df.loc[top, ["slug", "collection"]].assign(coseno=sims[top].round(3)).to_string())
