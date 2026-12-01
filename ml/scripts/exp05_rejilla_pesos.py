# %% [markdown]
# # Exp 5a: rejilla de pesos del cuestionario (solo AJUSTE)
# Criterio (confirmado por el usuario): recall@10 de relevantes SIN el objetivo t,
# promediado en los 4 escenarios (A/B x ruido 0/1), con 100 % de cumplimiento.
# Regla fijada antes de ver resultados: solo se cambia de los pesos iniciales si
# el bootstrap pareado contra ellos es significativo (IC 95 % > 0).

# %%
import itertools
import json
import time

import numpy as np
import pandas as pd

from perfumecrush.cuestionario import PESOS_INICIALES, RecomendadorCuestionario
from perfumecrush.evaluacion import (RAIZ, bootstrap_pareado, cargar_catalogo,
                                     construir_verdad, representacion_final)
from perfumecrush.simulador import generar_perfiles

K = 10
REJILLA = {"lambda_ctx": [0.0, 0.15, 0.3, 0.6],
           "lambda_rej": [0.25, 0.5, 1.0],
           "lambda_q": [0.0, 0.05, 0.1]}
CONDICIONES = [(e, r) for e in ["A", "B"] for r in [0, 1]]

df, id_a_fila = cargar_catalogo()
verdad = construir_verdad(df, id_a_fila)
split = json.loads((RAIZ / "data" / "split_cuestionario.json").read_text(encoding="utf-8"))
ajuste = [int(id_a_fila[i]) for i in split["ajuste"]]
# Exp 4–6 se calcularon antes de la regla de Exp 7: se fija para reproducirlos
rec = RecomendadorCuestionario(df, *representacion_final(df), excluir_coleccion_ancla=False)

configs = [dict(zip(REJILLA, v)) for v in itertools.product(*REJILLA.values())]
nombre = lambda c: f"ctx={c['lambda_ctx']}, rej={c['lambda_rej']}, q={c['lambda_q']}"
print(f"{len(configs)} configuraciones x {len(CONDICIONES)} condiciones x {len(ajuste)} perfiles")

# %%
# Los componentes (sim, ctx, rej, q, filtros) se calculan una vez por perfil;
# en cada configuración solo cambia la combinación lineal.
filas = []
inicio = time.time()
for escenario, ruido in CONDICIONES:
    perfiles, omitidos = generar_perfiles(rec, verdad, ajuste, escenario, ruido)
    assert omitidos == 0
    for t, resp, G, rel in perfiles:
        comp = rec.componentes(resp, PESOS_INICIALES)
        for c in configs:
            top = rec.top_con_tope_coleccion(rec.combinar(comp, {**PESOS_INICIALES, **c}), K)
            filas.append({"config": nombre(c), "escenario": escenario, "ruido": ruido, "t": t,
                          "recall_rel": len(rel.intersection(top)) / min(len(rel), K),
                          "hit_G": float(len(G.intersection(top)) > 0),
                          "rechazado": float((comp["rej"][top] >= 0.5).mean())})
    print(f"  condición {escenario}/{ruido} lista ({time.time() - inicio:.0f} s)")
res = pd.DataFrame(filas)
res.to_csv(RAIZ / "data" / "resultados" / "exp05_rejilla_ajuste.csv", index=False)

# %%
# Cumplimiento: ningún top puede tener acordes rechazados prominentes
assert res["rechazado"].max() == 0, "Hay configuraciones que incumplen el rechazo"

por_cond = res.pivot_table(index="config", columns=["escenario", "ruido"], values="recall_rel")
por_cond.columns = [f"rel {e}{r}" for e, r in por_cond.columns]
tabla = por_cond.assign(criterio=por_cond.mean(axis=1),
                        hit_G=res.groupby("config")["hit_G"].mean())
tabla = tabla.sort_values("criterio", ascending=False)
pd.set_option("display.width", 200)
print("\nTop 10 configuraciones (criterio = media de recall@10 rel sin t en 4 escenarios):")
print(tabla.head(10).round(4).to_string())
ini = nombre(PESOS_INICIALES)
print(f"\nPesos iniciales ({ini}): puesto {list(tabla.index).index(ini) + 1} de {len(tabla)}")
print(tabla.loc[[ini]].round(4).to_string())

# %%
# Efecto marginal de cada λ (media del criterio sobre el resto de la rejilla)
for lam in REJILLA:
    clave = res["config"].str.extract(rf"{lam.split('_')[1]}=([\d.]+)")[0].astype(float)
    print(f"\nCriterio medio por {lam}:")
    print(res.assign(v=clave).groupby("v")["recall_rel"].mean().round(4).to_string())

# %%
# Bootstrap pareado: mejor configuración vs pesos iniciales.
# Unidad = perfume objetivo t (media de sus 4 condiciones).
mejor = tabla.index[0]
por_t = res.pivot_table(index="t", columns="config", values=["recall_rel", "hit_G"])
a = pd.DataFrame({"criterio (recall rel sin t)": por_t[("recall_rel", ini)],
                  "hit@10 (G)": por_t[("hit_G", ini)]})
b = pd.DataFrame({"criterio (recall rel sin t)": por_t[("recall_rel", mejor)],
                  "hit@10 (G)": por_t[("hit_G", mejor)]})
print(f"\nBootstrap pareado mejor ({mejor}) - iniciales ({ini}):")
bs = bootstrap_pareado(a, b)
print(bs.round(4).to_string())
significativo = bs.loc["criterio (recall rel sin t)", "IC95 inferior"] > 0
elegido = mejor if (mejor != ini and significativo) else ini
print(f"\nPesos elegidos según la regla: {elegido}")
