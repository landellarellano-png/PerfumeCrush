# %% [markdown]
# # Exp 1: acordes ponderados con IDF vs. acordes v0 (solo desarrollo)
# Idea: compartir un acorde raro ("tuberose") dice más que compartir uno común
# ("woody"). IDF da más peso a los acordes que aparecen en pocos perfumes.

# %%
import numpy as np
import pandas as pd

from perfumecrush.evaluacion import (K, cargar_catalogo, cargar_split,
                                     construir_verdad, evaluar_por_perfume,
                                     matriz_acordes, normalizar_filas,
                                     recomendador_coseno)

SEMILLA_BOOTSTRAP = 42
N_REMUESTREOS = 1000

df, id_a_fila = cargar_catalogo()
verdad = construir_verdad(df, id_a_fila)
dev = cargar_split(id_a_fila, "desarrollo")
print("Perfumes de desarrollo:", len(dev))

# %%
# IDF suavizado (como scikit-learn): idf = ln((1 + N) / (1 + df)) + 1
# N = perfumes del catálogo, df = en cuántos perfumes aparece el acorde.
# No usa ningún voto de reminds_me_of: no hay fuga de información.
X, acordes = matriz_acordes(df)
N = X.shape[0]
doc_freq = (X > 0).sum(axis=0)
idf = np.log((1 + N) / (1 + doc_freq)) + 1

tabla_idf = pd.DataFrame({"acorde": acordes, "perfumes": doc_freq, "idf": idf.round(2)})
tabla_idf = tabla_idf.sort_values("perfumes", ascending=False)
print("\nAcordes más comunes (peso bajo):")
print(tabla_idf.head(8).to_string(index=False))
print("\nAcordes más raros (peso alto):")
print(tabla_idf.tail(8).to_string(index=False))
print(f"\nRango de idf: {idf.min():.2f} – {idf.max():.2f}")

# %%
# Dos recomendadores que solo difieren en la ponderación
acordes_v0 = recomendador_coseno(normalizar_filas(X))
acordes_idf = recomendador_coseno(normalizar_filas(X * idf))

# Métricas por perfume, en el mismo orden de filas -> comparación pareada
por_v0 = evaluar_por_perfume(acordes_v0, verdad, dev)
por_idf = evaluar_por_perfume(acordes_idf, verdad, dev)
assert (por_v0.index == por_idf.index).all()

resultados = pd.DataFrame({"acordes v0": por_v0.mean(),
                           "acordes IDF (Exp 1)": por_idf.mean()}).T
print(f"\nResultados sobre {len(dev)} perfumes de desarrollo:")
print(resultados.round(4).to_string())

# %%
# Bootstrap pareado: remuestreamos PERFUMES con reemplazo y en cada remuestreo
# calculamos la diferencia media (IDF - v0) sobre los mismos perfumes.
rng = np.random.default_rng(SEMILLA_BOOTSTRAP)
dif = (por_idf - por_v0).to_numpy()  # (n_perfumes, 2 métricas)
idx = rng.integers(0, len(dif), size=(N_REMUESTREOS, len(dif)))
dif_boot = dif[idx].mean(axis=1)    # (remuestreos, 2 métricas)

resumen = pd.DataFrame({
    "diferencia (IDF - v0)": dif.mean(axis=0),
    "IC95 inferior": np.percentile(dif_boot, 2.5, axis=0),
    "IC95 superior": np.percentile(dif_boot, 97.5, axis=0),
    "fracción remuestreos <= 0": (dif_boot <= 0).mean(axis=0),
}, index=por_v0.columns)
print(f"\nBootstrap pareado ({N_REMUESTREOS} remuestreos, semilla {SEMILLA_BOOTSTRAP}):")
print(resumen.round(4).to_string())

# %%
# ¿Cuántos perfumes cambian de acierto a fallo y al revés? (hit rate)
h0, h1 = por_v0[f"hit_rate@{K}"], por_idf[f"hit_rate@{K}"]
print(f"\nGana IDF (v0 falla, IDF acierta): {int(((h0 == 0) & (h1 == 1)).sum())}")
print(f"Pierde IDF (v0 acierta, IDF falla): {int(((h0 == 1) & (h1 == 0)).sum())}")
