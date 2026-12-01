# %% [markdown]
# # Subdivisión de DESARROLLO para el cuestionario: 70 % ajuste / 30 % validación
# La prueba ya se consumió en Exp 3; este split solo usa perfumes de desarrollo.

# %%
import json

import numpy as np

from perfumecrush.evaluacion import RAIZ, RUTA_SPLIT

RUTA = RAIZ / "data" / "split_cuestionario.json"
SEMILLA = 42
FRACCION_AJUSTE = 0.70

dev = sorted(json.loads(RUTA_SPLIT.read_text(encoding="utf-8"))["desarrollo"])
barajados = np.random.default_rng(SEMILLA).permutation(dev)
n = round(FRACCION_AJUSTE * len(barajados))
ajuste = sorted(int(i) for i in barajados[:n])
validacion = sorted(int(i) for i in barajados[n:])

# %%
if RUTA.exists():
    previo = json.loads(RUTA.read_text(encoding="utf-8"))
    assert previo["ajuste"] == ajuste and previo["validacion"] == validacion, \
        "data/split_cuestionario.json ya existe y es distinto: no se sobrescribe"
    print("data/split_cuestionario.json ya existía y coincide.")
else:
    RUTA.write_text(json.dumps({"semilla": SEMILLA, "fraccion_ajuste": FRACCION_AJUSTE,
                                "origen": "parte 'desarrollo' de data/split.json",
                                "ajuste": ajuste, "validacion": validacion}, indent=1),
                    encoding="utf-8")
    print("Guardado data/split_cuestionario.json")
print(f"ajuste: {len(ajuste)} | validación: {len(validacion)}")
