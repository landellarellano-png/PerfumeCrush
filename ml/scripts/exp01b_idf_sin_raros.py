# %% [markdown]
# # Exp 1b: acordes IDF quitando acordes con df < 5 perfumes (vs. Exp 1, desarrollo)
# Hipótesis: esos acordes son ruido o variantes ("Pear", "spice"...) y con IDF
# pesan ~9.6. Quitarlos limpia los vectores de unos pocos perfumes.

# %%
import numpy as np

from perfumecrush.evaluacion import (bootstrap_pareado, cargar_catalogo,
                                     cargar_split, construir_verdad,
                                     evaluar_por_perfume, idf_suavizado,
                                     matriz_acordes, normalizar_filas,
                                     recomendador_coseno)

MIN_DF = 5

df, id_a_fila = cargar_catalogo()
verdad = construir_verdad(df, id_a_fila)
dev = cargar_split(id_a_fila, "desarrollo")
X, acordes = matriz_acordes(df)

# %%
# Acordes que se eliminan y perfumes afectados
doc_freq = (X > 0).sum(axis=0)
quitar = doc_freq < MIN_DF
print(f"Acordes con df < {MIN_DF}: {quitar.sum()} de {len(acordes)}")
print(sorted(a for a, q in zip(acordes, quitar) if q))
afectados = (X[:, quitar] > 0).any(axis=1)
print(f"Perfumes afectados: {afectados.sum()} en catálogo, "
      f"{afectados[dev].sum()} entre las consultas de desarrollo")

# %%
# Exp 1: IDF con todos los acordes. Exp 1b: IDF solo con df >= MIN_DF.
# (El IDF de los acordes que quedan no cambia: depende solo de su propio df.)
X_1 = X * idf_suavizado(X)
X_1b = X[:, ~quitar] * idf_suavizado(X[:, ~quitar])
assert ((X_1b > 0).sum(axis=1) > 0).all(), "Algún perfume se quedó sin acordes"

por_1 = evaluar_por_perfume(recomendador_coseno(normalizar_filas(X_1)), verdad, dev)
por_1b = evaluar_por_perfume(recomendador_coseno(normalizar_filas(X_1b)), verdad, dev)

print(f"\nResultados sobre {len(dev)} perfumes de desarrollo:")
print(f"Exp 1  (IDF):              {por_1.mean().round(4).to_dict()}")
print(f"Exp 1b (IDF, df >= {MIN_DF}):      {por_1b.mean().round(4).to_dict()}")

# %%
print("\nBootstrap pareado Exp 1b - Exp 1 (1000 remuestreos, semilla 42):")
print(bootstrap_pareado(por_1, por_1b).round(4).to_string())
cambian = (por_1 != por_1b).any(axis=1)
print(f"\nPerfumes de desarrollo cuya métrica cambia: {int(cambian.sum())}")
