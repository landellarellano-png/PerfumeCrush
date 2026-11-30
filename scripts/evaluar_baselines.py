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

# %% [markdown]
# ## Fase 2: evaluador con reminds_me_of como verdad de campo
# Reglas (CLAUDE.md): up_votes > down_votes, votos totales >= 20,
# perfume dentro del catálogo; solo se evalúan perfumes con >= 3 relevantes.

# %%
MIN_VOTOS = 20
MIN_RELEVANTES = 3
K = 10

ids_catalogo = set(df["id"])


def relevantes_de(fila):
    """Filas del catálogo que la comunidad dice que 'le recuerdan' a este perfume."""
    pid = df.at[fila, "id"]
    rel = []
    for r in df.at[fila, "similar"]["reminds_me_of"]:
        votos = r["up_votes"] + r["down_votes"]
        if (r["up_votes"] > r["down_votes"] and votos >= MIN_VOTOS
                and r["id"] in ids_catalogo and r["id"] != pid):
            rel.append(int(id_a_fila[r["id"]]))
    return set(rel)


verdad = {i: relevantes_de(i) for i in range(len(df))}
verdad = {i: rel for i, rel in verdad.items() if len(rel) >= MIN_RELEVANTES}

n_rel = pd.Series({i: len(r) for i, r in verdad.items()})
print(f"\nPerfumes evaluables: {len(verdad)} de {len(df)} "
      f"({len(verdad) / len(df):.1%})")
print("Relevantes por perfume evaluable:")
print(n_rel.describe().round(1).to_string())

# %%
def evaluar(recomendador, k=K):
    """recomendador(fila, k) -> lista de k filas (sin incluir la propia).
    Devuelve hit rate@k y recall@k promediados sobre los perfumes evaluables."""
    hits, recalls = [], []
    for fila, rel in verdad.items():
        top = list(recomendador(fila, k))[:k]
        assert fila not in top, "El recomendador devolvió el propio perfume"
        aciertos = len(rel.intersection(top))
        hits.append(aciertos > 0)
        recalls.append(aciertos / min(len(rel), k))  # techo alcanzable = 1
    return {f"hit_rate@{k}": float(np.mean(hits)),
            f"recall@{k}": float(np.mean(recalls))}


# %%
# Prueba de cordura: un oráculo que devuelve los relevantes debe sacar 1.0
def oraculo(fila, k):
    return sorted(verdad[fila])[:k]


print("\nOráculo (debe ser 1.0):", evaluar(oraculo))

