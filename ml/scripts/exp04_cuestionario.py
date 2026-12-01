# %% [markdown]
# # Exp 4: recomendador del cuestionario con pesos iniciales (solo AJUSTE)
# Perfiles simulados (docs/diseno_cuestionario.md §5). Escenarios A (sin anclas) y
# B (1 ancla), ruido 0 y 1. Sistemas evaluados sobre los MISMOS perfiles (pareado).
# No se usa validación ni prueba.

# %%
import json

import numpy as np
import pandas as pd

from perfumecrush.cuestionario import PESOS_INICIALES, RecomendadorCuestionario
from perfumecrush.evaluacion import (RAIZ, bootstrap_pareado, cargar_catalogo,
                                     construir_verdad, representacion_final)
from perfumecrush.simulador import evaluar_perfiles, generar_perfiles

df, id_a_fila = cargar_catalogo()
verdad = construir_verdad(df, id_a_fila)
split = json.loads((RAIZ / "data" / "split_cuestionario.json").read_text(encoding="utf-8"))
ajuste = [int(id_a_fila[i]) for i in split["ajuste"]]
# Exp 4–6 se calcularon antes de la regla de Exp 7: se fija para reproducirlos
rec = RecomendadorCuestionario(df, *representacion_final(df), excluir_coleccion_ancla=False)
print("Perfumes de ajuste:", len(ajuste))
print("Perfumes por familia dominante (tamaño de cada prototipo):")
print(pd.Series(rec.n_por_familia).sort_values(ascending=False).to_string())

# %%
# Demo: un perfil a mano
resp = {"genero": "femenino", "familias_gustan": ["dulce / gourmand", "floral blanca"],
        "familias_rechazo": ["cuero / ahumada"], "temporadas": ["winter", "autumn"],
        "momento": "night", "intensidad": "intensa", "anclas": []}
top = rec.recomendar(resp)
print("\nDemo:", resp)
print(df.loc[top, ["slug", "gender", "collection"]].to_string())

# %%
SIN_PESOS = {**PESOS_INICIALES, "lambda_ctx": 0.0, "lambda_rej": 0.0, "lambda_q": 0.0}
sistemas = {
    "popularidad (género)": lambda r, k: rec.recomendar_popular(r, k),
    "solo similitud (λ=0)": lambda r, k: rec.recomendar(r, k, SIN_PESOS),
    "completo (pesos iniciales)": lambda r, k: rec.recomendar(r, k, PESOS_INICIALES),
}

filas_tabla, por = [], {}
for escenario in ["A", "B"]:
    for ruido in [0, 1]:
        perfiles, omitidos = generar_perfiles(rec, verdad, ajuste, escenario, ruido)
        for nombre, f in sistemas.items():
            p = evaluar_perfiles(f, rec, perfiles)
            por[(escenario, ruido, nombre)] = p
            filas_tabla.append({"escenario": escenario, "ruido": ruido, "sistema": nombre,
                                "perfiles": len(p), "omitidos": omitidos, **p.mean().to_dict()})

tabla = pd.DataFrame(filas_tabla).set_index(["escenario", "ruido", "sistema"])
pd.set_option("display.width", 250)
print("\nResultados en AJUSTE (medias por perfil):")
print(tabla.round(3).to_string())

# %%
metricas = ["hit@10 (G)", "recall@10 (G)", "recall@10 (rel sin t)"]
for escenario in ["A", "B"]:
    for ruido in [0, 1]:
        completo = por[(escenario, ruido, "completo (pesos iniciales)")][metricas]
        for base in ["solo similitud (λ=0)", "popularidad (género)"]:
            b = por[(escenario, ruido, base)][metricas]
            print(f"\nBootstrap pareado completo - {base} | escenario {escenario}, ruido {ruido}:")
            print(bootstrap_pareado(b, completo).round(4).to_string())
