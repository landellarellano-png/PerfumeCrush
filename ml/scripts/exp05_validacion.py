# %% [markdown]
# # Exp 5b: evaluación del cuestionario en VALIDACIÓN (una sola vez)
# Pesos congelados de Exp 5a. Nada se ajusta después de ver validación.
# Uso: python scripts/exp05_validacion.py ajuste      (verificación: reproduce Exp 5a)
#      python scripts/exp05_validacion.py validacion  (evaluación final, una vez)

# %%
import json
import sys

import pandas as pd

from perfumecrush.cuestionario import (PESOS_AJUSTADOS, PESOS_INICIALES,
                                       RecomendadorCuestionario)
from perfumecrush.evaluacion import (RAIZ, bootstrap_pareado, cargar_catalogo,
                                     construir_verdad, representacion_final)
from perfumecrush.simulador import evaluar_perfiles, generar_perfiles

PARTE = sys.argv[1] if len(sys.argv) > 1 else "ajuste"
assert PARTE in ("ajuste", "validacion")

df, id_a_fila = cargar_catalogo()
verdad = construir_verdad(df, id_a_fila)
split = json.loads((RAIZ / "data" / "split_cuestionario.json").read_text(encoding="utf-8"))
filas = [int(id_a_fila[i]) for i in split[PARTE]]
# Exp 4–6 se calcularon antes de la regla de Exp 7: se fija para reproducirlos
rec = RecomendadorCuestionario(df, *representacion_final(df), excluir_coleccion_ancla=False)
print(f"Parte: {PARTE} ({len(filas)} perfumes)")

SIN_PESOS = {**PESOS_INICIALES, "lambda_ctx": 0.0, "lambda_rej": 0.0, "lambda_q": 0.0}
sistemas = {
    "popularidad (género)": lambda r, k: rec.recomendar_popular(r, k),
    "solo similitud (λ=0)": lambda r, k: rec.recomendar(r, k, SIN_PESOS),
    "pesos iniciales": lambda r, k: rec.recomendar(r, k, PESOS_INICIALES),
    "pesos ajustados (5a)": lambda r, k: rec.recomendar(r, k, PESOS_AJUSTADOS),
}

# %%
por, filas_tabla = {}, []
for escenario in ["A", "B"]:
    for ruido in [0, 1]:
        perfiles, omitidos = generar_perfiles(rec, verdad, filas, escenario, ruido)
        for nombre, f in sistemas.items():
            p = evaluar_perfiles(f, rec, perfiles)
            por[(escenario, ruido, nombre)] = p
            filas_tabla.append({"escenario": escenario, "ruido": ruido, "sistema": nombre,
                                "omitidos": omitidos, **p.mean().to_dict()})
tabla = pd.DataFrame(filas_tabla).set_index(["escenario", "ruido", "sistema"])
pd.set_option("display.width", 250)
print("\nResultados por escenario:")
print(tabla.round(3).to_string())

# %%
# Criterio de Exp 5a por sistema: media de las 4 condiciones por perfume t
def por_t(nombre, metrica):
    return pd.concat([por[(e, r, nombre)][metrica] for e in "AB" for r in (0, 1)],
                     axis=1).mean(axis=1)


metricas = {"criterio (recall rel sin t)": "recall@10 (rel sin t)", "hit@10 (G)": "hit@10 (G)"}
resumen = {n: {m: por_t(n, col) for m, col in metricas.items()} for n in sistemas}
print("\nCriterio (media de las 4 condiciones):")
print(pd.DataFrame({n: {m: v.mean() for m, v in d.items()} for n, d in resumen.items()}).T
      .round(4).to_string())

ref = pd.DataFrame(resumen["pesos ajustados (5a)"])
for n in ["pesos iniciales", "solo similitud (λ=0)", "popularidad (género)"]:
    print(f"\nBootstrap pareado (pesos ajustados) - ({n}):")
    print(bootstrap_pareado(pd.DataFrame(resumen[n]), ref).round(4).to_string())
