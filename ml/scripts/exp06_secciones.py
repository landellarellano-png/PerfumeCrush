# %% [markdown]
# # Exp 6: resultados por secciones de popularidad (solo AJUSTE, descriptivo)
# "Populares" = tercio más votado del catálogo; "Menos conocidos" = tercio menos votado.
# 5 por sección, máximo 2 por colección en el conjunto. Pesos ajustados (Exp 5a).
# No se ajusta nada: solo se mide el coste/beneficio de mostrar secciones.

# %%
import json

import numpy as np
import pandas as pd

from perfumecrush.cuestionario import (PESOS_AJUSTADOS, SECCIONES,
                                       RecomendadorCuestionario)
from perfumecrush.evaluacion import (RAIZ, bootstrap_pareado, cargar_catalogo,
                                     construir_verdad, representacion_final)
from perfumecrush.simulador import generar_perfiles

df, id_a_fila = cargar_catalogo()
verdad = construir_verdad(df, id_a_fila)
split = json.loads((RAIZ / "data" / "split_cuestionario.json").read_text(encoding="utf-8"))
ajuste = [int(id_a_fila[i]) for i in split["ajuste"]]
# Exp 4–6 se calcularon antes de la regla de Exp 7: se fija para reproducirlos
rec = RecomendadorCuestionario(df, *representacion_final(df), excluir_coleccion_ancla=False)
nivel = rec.nivel_popularidad
gente = df["people"].to_numpy()
print("Cortes de tercil de people:", rec.cortes_popularidad.round(0))

# %%
# ¿De qué tercio son los relevantes? (sesgo de la verdad de campo)
rel_todos = [r for t in ajuste for r in verdad[t]]
print("Relevantes de ajuste por tercio de popularidad:")
print(pd.Series(nivel[rel_todos]).map({0: "bajo", 1: "medio", 2: "alto"})
      .value_counts(normalize=True).round(3).to_string())

# %%
# Demo
resp = {"genero": "femenino", "familias_gustan": ["dulce / gourmand", "floral blanca"],
        "familias_rechazo": ["cuero / ahumada"], "temporadas": ["winter", "autumn"],
        "momento": "night", "intensidad": "intensa", "anclas": []}
for nombre, filas in rec.recomendar_por_secciones(resp, pesos=PESOS_AJUSTADOS).items():
    print(f"\n{nombre}:")
    print(df.loc[filas, ["slug", "people"]].to_string())


# %%
def metricas(top, G, rel, rango, k):
    """Métricas de una lista de recomendaciones de tamaño k."""
    return {"hit (G)": float(len(G.intersection(top)) > 0),
            "recall (rel sin t)": len(rel.intersection(top)) / min(len(rel), k),
            "puesto global mediano": float(np.median(rango[top])) + 1,
            "people mediana": float(np.median(gente[top]))}


filas_res = []
for escenario in ["A", "B"]:
    for ruido in [0, 1]:
        perfiles, _ = generar_perfiles(rec, verdad, ajuste, escenario, ruido)
        for t, resp, G, rel in perfiles:
            score = rec.puntuar(resp, PESOS_AJUSTADOS)
            rango = np.empty(len(score), dtype=int)
            rango[np.argsort(-score, kind="stable")] = np.arange(len(score))
            top10 = rec.top_con_tope_coleccion(score, 10)
            secc = rec.recomendar_por_secciones(resp, 5, PESOS_AJUSTADOS)
            listas = {"top 10 global": (top10, 10), "top 5 global": (top10[:5], 5),
                      "secciones juntas (10)": (sum(secc.values(), []), 10)}
            listas.update({f"sección: {n}": (f, 5) for n, f in secc.items()})
            base = {"escenario": escenario, "ruido": ruido, "t": t}
            for nombre, (top, k) in listas.items():
                fila = {**base, "lista": nombre, **metricas(top, G, rel, rango, k)}
                # Recall dentro de la sección: solo relevantes de ese tercio
                if nombre.startswith("sección: "):
                    rel_sec = {r for r in rel if nivel[r] == SECCIONES[nombre[9:]]}
                    fila["recall dentro de sección"] = (
                        len(rel_sec.intersection(top)) / min(len(rel_sec), k)
                        if rel_sec else np.nan)
                    fila["tiene relevantes del tercio"] = float(bool(rel_sec))
                filas_res.append(fila)
res = pd.DataFrame(filas_res)
res.to_csv(RAIZ / "data" / "resultados" / "exp06_secciones_ajuste.csv", index=False)

# %%
pd.set_option("display.width", 250)
orden = ["top 10 global", "secciones juntas (10)", "top 5 global",
         "sección: populares", "sección: fuera del radar"]
print("\nMedia de las 4 condiciones (ajuste):")
print(res.groupby("lista").mean(numeric_only=True).drop(columns=["ruido", "t"])
      .loc[orden].round(4).to_string())
print("\nRecall (rel sin t) por condición:")
print(res.pivot_table(index="lista", columns=["escenario", "ruido"],
                      values="recall (rel sin t)").loc[orden].round(4).to_string())

# %%
# Bootstrap pareado (unidad = perfume t, media de sus 4 condiciones)
def por_t(lista):
    return (res[res["lista"] == lista].groupby("t")[["recall (rel sin t)", "hit (G)"]].mean())


print("\nBootstrap pareado: secciones juntas (10) - top 10 global:")
print(bootstrap_pareado(por_t("top 10 global"), por_t("secciones juntas (10)")).round(4).to_string())
print("\nBootstrap pareado: sección populares - sección fuera del radar (ambas k=5):")
print(bootstrap_pareado(por_t("sección: fuera del radar"), por_t("sección: populares")).round(4).to_string())
