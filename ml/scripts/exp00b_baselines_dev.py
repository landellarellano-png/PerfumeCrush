# %% [markdown]
# # Exp 0b: líneas base de Exp 0, solo sobre los perfumes de desarrollo
# La parte de prueba de data/split.json NO se usa aquí.

# %%
import numpy as np
import pandas as pd

from perfumecrush.evaluacion import (K, cargar_catalogo, cargar_split,
                                     construir_verdad, evaluar,
                                     matriz_acordes, normalizar_filas,
                                     recomendador_coseno)

df, id_a_fila = cargar_catalogo()
verdad = construir_verdad(df, id_a_fila)
dev = cargar_split(id_a_fila, "desarrollo")
assert all(f in verdad for f in dev)
print("Perfumes de desarrollo:", len(dev))

ids_catalogo = set(df["id"])

# %%
# 1) Aleatorio: k perfumes al azar, sin el propio
def hacer_aleatorio(semilla):
    rng = np.random.default_rng(semilla)

    def recomendar(fila, k):
        cand = rng.choice(len(df), size=k + 1, replace=False)
        return [c for c in cand if c != fila][:k]
    return recomendar


# 2) Popularidad: siempre los más votados (people), sin el propio
orden_popular = np.argsort(-df["people"].to_numpy())


def popularidad(fila, k):
    return [c for c in orden_popular[:k + 1] if c != fila][:k]


# 3) Acordes v0: strength/100, normalizado L2, coseno
X, _ = matriz_acordes(df)
acordes_v0 = recomendador_coseno(normalizar_filas(X))


# 4) also_liked de Fragrantica, en su orden, filtrado al catálogo
def also_liked(fila, k):
    pid = df.at[fila, "id"]
    return [int(id_a_fila[r["id"]]) for r in df.at[fila, "similar"]["also_liked"]
            if r["id"] in ids_catalogo and r["id"] != pid][:k]


# %%
res_aleatorio = pd.DataFrame([evaluar(hacer_aleatorio(s), verdad, dev)
                              for s in range(42, 47)])

resultados = pd.DataFrame({
    "aleatorio (media 5 semillas)": res_aleatorio.mean(),
    "popularidad": pd.Series(evaluar(popularidad, verdad, dev)),
    "acordes coseno (v0)": pd.Series(evaluar(acordes_v0, verdad, dev)),
    "also_liked (Fragrantica)": pd.Series(evaluar(also_liked, verdad, dev)),
}).T

# Error estándar del hit rate (proporción): sqrt(p(1-p)/n)
p = resultados[f"hit_rate@{K}"]
resultados[f"ee_hit_rate@{K}"] = np.sqrt(p * (1 - p) / len(dev))

print("\nDesviación del aleatorio entre semillas:")
print(res_aleatorio.std().round(4).to_string())
print(f"\nResultados sobre {len(dev)} perfumes de desarrollo:")
print(resultados.round(4).to_string())
