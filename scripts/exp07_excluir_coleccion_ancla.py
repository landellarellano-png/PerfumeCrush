# %% [markdown]
# # Exp 7: efecto de excluir la colección del ancla (solo AJUSTE, descriptivo)
# Escenario B (1 ancla), ruido 0 y 1, pesos ajustados, top 10 global.
# Se comparan los MISMOS perfiles con la regla desactivada y activada.

# %%
import json

import numpy as np
import pandas as pd

from perfumecrush.cuestionario import PESOS_AJUSTADOS, RecomendadorCuestionario
from perfumecrush.evaluacion import (RAIZ, bootstrap_pareado, cargar_catalogo,
                                     construir_verdad, representacion_final)
from perfumecrush.simulador import evaluar_perfiles, generar_perfiles

df, id_a_fila = cargar_catalogo()
verdad = construir_verdad(df, id_a_fila)
split = json.loads((RAIZ / "data" / "split_cuestionario.json").read_text(encoding="utf-8"))
ajuste = [int(id_a_fila[i]) for i in split["ajuste"]]
rec = RecomendadorCuestionario(df, *representacion_final(df))
col = rec.coleccion
recomendar = lambda r, k: rec.recomendar(r, k, PESOS_AJUSTADOS)

# %%
metricas = ["hit@10 (G)", "recall@10 (G)", "recall@10 (rel sin t)", "marcas distintas"]
for ruido in [0, 1]:
    perfiles, _ = generar_perfiles(rec, verdad, ajuste, "B", ruido)
    # ¿Cuántas veces el objetivo o sus relevantes comparten colección con el ancla?
    t_misma = np.mean([col[t] == col[r["anclas"][0]] for t, r, G, rel in perfiles])
    rel_misma = np.mean([np.mean([col[x] == col[r["anclas"][0]] for x in rel])
                         for t, r, G, rel in perfiles])
    por = {}
    for regla in [False, True]:
        rec.excluir_coleccion_ancla = regla
        por[regla] = evaluar_perfiles(recomendar, rec, perfiles)[metricas]
    print(f"\n=== Escenario B, ruido {ruido} ({len(perfiles)} perfiles) ===")
    print(f"Objetivo t en la colección del ancla: {t_misma:.1%} | "
          f"relevantes en la colección del ancla: {rel_misma:.1%}")
    print(pd.DataFrame({"sin regla": por[False].mean(),
                        "con regla": por[True].mean()}).T.round(4).to_string())
    print("Bootstrap pareado (con regla - sin regla):")
    print(bootstrap_pareado(por[False], por[True]).round(4).to_string())

# %%
# Evaluación justa con la regla: quitamos de G y de rel los perfumes de la colección
# del ancla (ya no son recomendables por diseño). Se comparan ambas versiones del
# sistema sobre esa verdad reducida (perfiles que conservan algún relevante).
print("\n=== Verdad reducida: sin perfumes de la colección del ancla ===")
for ruido in [0, 1]:
    perfiles, _ = generar_perfiles(rec, verdad, ajuste, "B", ruido)
    reducidos = []
    for t, r, G, rel in perfiles:
        c = col[r["anclas"][0]]
        G2 = {x for x in G if col[x] != c}
        rel2 = {x for x in rel if col[x] != c}
        if G2 and rel2:
            reducidos.append((t, r, G2, rel2))
    por = {}
    for regla in [False, True]:
        rec.excluir_coleccion_ancla = regla
        por[regla] = evaluar_perfiles(recomendar, rec, reducidos)[metricas]
    print(f"\nRuido {ruido}: {len(reducidos)} de {len(perfiles)} perfiles conservan relevantes")
    print(pd.DataFrame({"sin regla": por[False].mean(),
                        "con regla": por[True].mean()}).T.round(4).to_string())
    print("Bootstrap pareado (con regla - sin regla):")
    print(bootstrap_pareado(por[False], por[True]).round(4).to_string())
rec.excluir_coleccion_ancla = True
