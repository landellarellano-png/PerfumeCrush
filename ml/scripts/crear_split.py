# %% [markdown]
# # Partición fija de los perfumes evaluables: 70 % desarrollo / 30 % prueba
# Solo se parten los perfumes que se *consultan*; los candidatos a recomendar
# siguen siendo todo el catálogo. La prueba no se usa hasta que se pida.

# %%
import json

import numpy as np

from perfumecrush.evaluacion import (RUTA_SPLIT, cargar_catalogo,
                                     construir_verdad)

SEMILLA = 42
FRACCION_DESARROLLO = 0.70

# %%
df, id_a_fila = cargar_catalogo()
verdad = construir_verdad(df, id_a_fila)

# Ordenamos los ids para que la partición no dependa del orden del archivo
ids_evaluables = np.sort(df.loc[list(verdad), "id"].to_numpy())
print("Perfumes evaluables:", len(ids_evaluables))

# %%
# Barajamos con semilla fija y cortamos en 70 / 30
rng = np.random.default_rng(SEMILLA)
barajados = rng.permutation(ids_evaluables)
n_dev = round(FRACCION_DESARROLLO * len(barajados))
desarrollo = sorted(int(i) for i in barajados[:n_dev])
prueba = sorted(int(i) for i in barajados[n_dev:])
assert not set(desarrollo) & set(prueba)

# %%
# Si ya existe una partición, no la sobrescribimos: debe ser fija
if RUTA_SPLIT.exists():
    previo = json.loads(RUTA_SPLIT.read_text(encoding="utf-8"))
    assert previo["desarrollo"] == desarrollo and previo["prueba"] == prueba, \
        "data/split.json ya existe y es distinto: no se sobrescribe"
    print("data/split.json ya existía y coincide.")
else:
    RUTA_SPLIT.write_text(json.dumps({
        "semilla": SEMILLA,
        "fraccion_desarrollo": FRACCION_DESARROLLO,
        "criterio": "perfumes con >= 3 reminds_me_of relevantes (ver EXPERIMENTS.md)",
        "desarrollo": desarrollo,
        "prueba": prueba,
    }, indent=1), encoding="utf-8")
    print("Guardado data/split.json")

# %%
# Comprobación: ¿las dos partes se parecen? (no deberían diferir mucho)
for nombre, ids in [("desarrollo", desarrollo), ("prueba", prueba)]:
    filas = id_a_fila[ids].to_numpy()
    n_rel = np.array([len(verdad[f]) for f in filas])
    gente = df.loc[filas, "people"]
    print(f"{nombre:>10}: {len(ids)} perfumes | relevantes media {n_rel.mean():.2f} "
          f"| people mediana {gente.median():.0f}")
