# %% [markdown]
# # Exp 2: notas como segundo bloque (acordes Exp 1b + notas IDF), beta en {0.5, 1.0}
# Solo desarrollo. beta se elige por desarrollo; la prueba no se toca.
# Con bloques normalizados: sim = (cos_acordes + beta^2 * cos_notas) / (1 + beta^2)

# %%
import numpy as np
import pandas as pd

from perfumecrush.evaluacion import (bootstrap_pareado, cargar_catalogo,
                                     cargar_split, construir_verdad,
                                     evaluar_por_perfume, idf_suavizado,
                                     matriz_acordes, normalizar_filas,
                                     recomendador_coseno)

MIN_DF_ACORDES = 5
BETAS = [0.5, 1.0]

df, id_a_fila = cargar_catalogo()
verdad = construir_verdad(df, id_a_fila)
dev = cargar_split(id_a_fila, "desarrollo")

# %%
# Bloque de acordes = Exp 1b (IDF, solo acordes con df >= 5)
X, _ = matriz_acordes(df)
X = X[:, (X > 0).sum(axis=0) >= MIN_DF_ACORDES]
A = normalizar_filas(X * idf_suavizado(X))


# %%
# Bloque de notas: niveles (top/middle/base) + lista plana, identificadas por slug.
# Nota repetida entre niveles -> peso máximo. Si todos los pesos del perfume
# son 0, cada nota cuenta como presente (valor 1).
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
notas = sorted({s for p in pesos_por_perfume for s in p})
col = {s: j for j, s in enumerate(notas)}
M = np.zeros((len(df), len(notas)), dtype=np.float32)
for i, p in enumerate(pesos_por_perfume):
    for s, w in p.items():
        M[i, col[s]] = w

print(f"Notas distintas: {len(notas)} | notas con peso > 0 por perfume (media): "
      f"{(M > 0).sum(axis=1).mean():.1f}")
print("Perfumes con todos los pesos en 0 (pasan a presencia):",
      int(sum(all(n['weight'] == 0 for nivel in ('top', 'middle', 'base')
                  for n in d['tiered'].get(nivel) or []) and
              all(n['weight'] == 0 for n in d.get('flat') or [])
              for d in df['notes'])))
assert ((M > 0).sum(axis=1) > 0).all(), "Algún perfume quedó sin notas"

idf_n = idf_suavizado(M)
B = normalizar_filas(M * idf_n)
print(f"Rango de idf en notas: {idf_n.min():.2f} – {idf_n.max():.2f}")


# %%
# Concatenamos [acordes, beta * notas] y normalizamos para usar coseno
def combinar(beta):
    return normalizar_filas(np.hstack([A, beta * B]).astype(np.float32))


por = {"Exp 1b (solo acordes)": evaluar_por_perfume(recomendador_coseno(A), verdad, dev)}
for beta in BETAS:
    por[f"Exp 2 beta={beta}"] = evaluar_por_perfume(
        recomendador_coseno(combinar(beta)), verdad, dev)

resultados = pd.DataFrame({k: v.mean() for k, v in por.items()}).T
print(f"\nResultados sobre {len(dev)} perfumes de desarrollo:")
print(resultados.round(4).to_string())

# %%
base = por["Exp 1b (solo acordes)"]
for beta in BETAS:
    print(f"\nBootstrap pareado Exp 2 beta={beta} - Exp 1b:")
    print(bootstrap_pareado(base, por[f"Exp 2 beta={beta}"]).round(4).to_string())

print("\nBootstrap pareado beta=1.0 - beta=0.5:")
print(bootstrap_pareado(por["Exp 2 beta=0.5"], por["Exp 2 beta=1.0"]).round(4).to_string())
