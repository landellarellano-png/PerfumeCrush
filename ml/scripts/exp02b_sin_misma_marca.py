# %% [markdown]
# # Exp 2b: acordes (1b) vs acordes+notas (beta=1.0) excluyendo la misma marca
# Para cada perfume consultado se quitan de los candidatos Y de los relevantes los
# perfumes de su misma marca. Mide si la mejora de las notas viene de encontrar
# flankers (Sauvage EDT -> Sauvage EDP) o también parecidos entre marcas.
# Solo desarrollo.

# %%
import numpy as np
import pandas as pd

from perfumecrush.evaluacion import (MIN_RELEVANTES, bootstrap_pareado,
                                     cargar_catalogo, cargar_split,
                                     construir_verdad, evaluar_por_perfume,
                                     idf_suavizado, matriz_acordes,
                                     normalizar_filas)

MIN_DF_ACORDES = 5
BETA = 1.0

df, id_a_fila = cargar_catalogo()
verdad = construir_verdad(df, id_a_fila)
dev = cargar_split(id_a_fila, "desarrollo")
marca = df["brand"].to_numpy()

# %%
# Relevantes sin la misma marca; solo siguen evaluables los que tienen >= 3
rel_total = sum(len(verdad[f]) for f in dev)
rel_misma = sum(sum(marca[r] == marca[f] for r in verdad[f]) for f in dev)
print(f"Relevantes de desarrollo que son de la misma marca: {rel_misma} de {rel_total} "
      f"({rel_misma / rel_total:.1%})")

verdad_otra = {f: {r for r in verdad[f] if marca[r] != marca[f]} for f in dev}
dev_2b = [f for f in dev if len(verdad_otra[f]) >= MIN_RELEVANTES]
print(f"Perfumes de desarrollo evaluables sin misma marca: {len(dev_2b)} de {len(dev)} "
      f"({len(dev_2b) / len(dev):.1%})")

# %%
# Matrices: acordes Exp 1b y acordes+notas Exp 2 (mismo código que exp02_notas.py)
X, _ = matriz_acordes(df)
X = X[:, (X > 0).sum(axis=0) >= MIN_DF_ACORDES]
A = normalizar_filas(X * idf_suavizado(X))


def pesos_notas(notas):
    todas = [n for nivel in ("top", "middle", "base")
             for n in notas["tiered"].get(nivel) or []]
    todas += notas.get("flat") or []
    pesos = {}
    for n in todas:
        pesos[n["slug"]] = max(pesos.get(n["slug"], 0), n["weight"] / 100)
    if pesos and all(p == 0 for p in pesos.values()):
        pesos = {s: 1.0 for s in pesos}
    return pesos


pesos_por_perfume = df["notes"].apply(pesos_notas)
col = {s: j for j, s in enumerate(sorted({s for p in pesos_por_perfume for s in p}))}
M = np.zeros((len(df), len(col)), dtype=np.float32)
for i, p in enumerate(pesos_por_perfume):
    for s, w in p.items():
        M[i, col[s]] = w
B = normalizar_filas(M * idf_suavizado(M))
AB = normalizar_filas(np.hstack([A, BETA * B]).astype(np.float32))


# %%
# Recomendador coseno que además descarta candidatos de la misma marca
def recomendador_otra_marca(Xn):
    def recomendar(fila, k):
        sims = Xn @ Xn[fila]
        sims[marca == marca[fila]] = -np.inf  # incluye el propio perfume
        top = np.argpartition(-sims, k)[:k]
        return top[np.argsort(-sims[top])]
    return recomendar


por_a = evaluar_por_perfume(recomendador_otra_marca(A), verdad_otra, dev_2b)
por_ab = evaluar_por_perfume(recomendador_otra_marca(AB), verdad_otra, dev_2b)

resultados = pd.DataFrame({"Exp 1b acordes (sin misma marca)": por_a.mean(),
                           f"Exp 2 acordes+notas b={BETA} (sin misma marca)": por_ab.mean()}).T
print(f"\nResultados sobre {len(dev_2b)} perfumes de desarrollo (sin misma marca):")
print(resultados.round(4).to_string())

print("\nBootstrap pareado (acordes+notas) - (acordes), 1000 remuestreos, semilla 42:")
print(bootstrap_pareado(por_a, por_ab).round(4).to_string())
