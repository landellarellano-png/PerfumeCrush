# %% [markdown]
# # Exp 7b: efecto de la regla de colecciones en "parecidos a uno" (solo DESARROLLO)
# V0 = sin reglas (Exp 3) · V1 = máx. 2 por colección · V2 = regla CLAUDE.md
# (excluir la colección del perfume consultado + máx. 2 por colección).
# Verdad original y verdad reducida (sin relevantes de la colección consultada).
# Descriptivo: la regla ya está decidida. No se usan prueba ni validación.

# %%
import numpy as np
import pandas as pd

from perfumecrush.evaluacion import (K, bootstrap_pareado, cargar_catalogo, cargar_split,
                                     construir_verdad, representacion_final)
from perfumecrush.web_referencia import ReferenciaWeb

df, id_a_fila = cargar_catalogo()
verdad = construir_verdad(df, id_a_fila)
dev = cargar_split(id_a_fila, "desarrollo")
web = ReferenciaWeb(df, *representacion_final(df))
col = web.rec.coleccion

VARIANTES = {"V0 sin reglas": dict(excluir_coleccion=False, max_por_coleccion=False),
             "V1 máx. 2 por colección": dict(excluir_coleccion=False, max_por_coleccion=True),
             "V2 regla CLAUDE.md": dict(excluir_coleccion=True, max_por_coleccion=True)}

# %%
rel_misma = [sum(col[r] == col[q] for r in verdad[q]) for q in dev]
total_rel = sum(len(verdad[q]) for q in dev)
print(f"Relevantes de desarrollo en la colección consultada: {sum(rel_misma)} de {total_rel} "
      f"({sum(rel_misma) / total_rel:.1%}); perfumes con alguno: "
      f"{np.mean([x > 0 for x in rel_misma]):.1%}")

tops = {v: {q: web.filas_parecidos(q, K, **kw)[0] for q in dev} for v, kw in VARIANTES.items()}


def evaluar(verdad_q, filas):
    regs = []
    for q in filas:
        rel = verdad_q[q]
        regs.append({"q": q})
        for v in VARIANTES:
            a = len(rel.intersection(tops[v][q]))
            regs[-1][(v, "hit@10")] = float(a > 0)
            regs[-1][(v, "recall@10")] = a / min(len(rel), K)
    return pd.DataFrame(regs).set_index("q")


reducida = {q: {r for r in verdad[q] if col[r] != col[q]} for q in dev}
dev_red = [q for q in dev if reducida[q]]
res = {"original": evaluar(verdad, dev), "reducida": evaluar(reducida, dev_red)}

# %%
pd.set_option("display.width", 200)
for nombre, r in res.items():
    tabla = pd.DataFrame({v: {m: r[(v, m)].mean() for m in ["hit@10", "recall@10"]}
                          for v in VARIANTES}).T
    print(f"\n=== Verdad {nombre} ({len(r)} perfumes) ===")
    print(tabla.round(4).to_string())
    base = pd.DataFrame({m: r[("V0 sin reglas", m)] for m in ["hit@10", "recall@10"]})
    for v in ["V1 máx. 2 por colección", "V2 regla CLAUDE.md"]:
        nuevo = pd.DataFrame({m: r[(v, m)] for m in ["hit@10", "recall@10"]})
        print(f"Bootstrap pareado {v} - V0:")
        print(bootstrap_pareado(base, nuevo).round(4).to_string())
