# %% [markdown]
# # Catálogo filtrado: data/perfumes_final.jsonl a partir del crudo de Kaggle
# Criterios (CLAUDE.md): people >= 500, o year >= 2020 y people >= 200.
# Se descartan los perfumes sin acordes. Se conservan solo los campos que usa el proyecto.
# Uso: python scripts/crear_catalogo.py [ruta_del_crudo]   (por defecto: data/crudo/perfumes.jsonl)
# Si el catálogo ya existe, solo verifica que coincide y no lo sobrescribe.

# %%
import json
import math
import sys
from pathlib import Path

from perfumecrush.evaluacion import RAIZ, RUTA_CATALOGO

RUTA_CRUDO = Path(sys.argv[1]) if len(sys.argv) > 1 else RAIZ / "data" / "crudo" / "perfumes.jsonl"

MIN_PEOPLE = 500
MIN_PEOPLE_RECIENTE = 200
ANIO_RECIENTE = 2020
CAMPOS = ["id", "slug", "name", "brand", "year", "collection", "gender", "accords",
          "notes", "rating", "longevity", "sillage", "community_gender", "seasons",
          "daypart", "people", "similar"]


def numero(x):
    """Número o None (los nulos pueden venir como None o NaN)."""
    return None if x is None or (isinstance(x, float) and math.isnan(x)) else x


def entra_en_catalogo(p):
    people, year = numero(p.get("people")), numero(p.get("year"))
    if not p.get("accords"):
        return False
    if people is None:
        return False
    return people >= MIN_PEOPLE or (
        year is not None and year >= ANIO_RECIENTE and people >= MIN_PEOPLE_RECIENTE)


# %%
# Leemos el crudo línea a línea (~550 MB): no hace falta cargarlo entero en memoria
catalogo, total = [], 0
with open(RUTA_CRUDO, encoding="utf-8") as f:
    for linea in f:
        total += 1
        p = json.loads(linea)
        if entra_en_catalogo(p):
            catalogo.append({c: p.get(c) for c in CAMPOS})
print(f"Perfumes en el crudo: {total} | en el catálogo: {len(catalogo)}")


# %%
# Si ya existe, comparamos valores (no bytes: el archivo previo puede tener
# 9251.0 donde aquí hay 9251, o NaN donde aquí hay null)
def normalizar(v):
    if isinstance(v, dict):
        return {k: normalizar(x) for k, x in v.items()}
    if isinstance(v, list):
        return [normalizar(x) for x in v]
    if isinstance(v, float):
        return None if math.isnan(v) else (int(v) if v.is_integer() else v)
    return v


if RUTA_CATALOGO.exists():
    with open(RUTA_CATALOGO, encoding="utf-8") as f:
        previo = [json.loads(linea) for linea in f]
    assert len(previo) == len(catalogo), f"Tamaños distintos: {len(previo)} vs {len(catalogo)}"
    assert [p["id"] for p in previo] == [p["id"] for p in catalogo], "Ids u orden distintos"
    distintos = [p["id"] for p, q in zip(previo, catalogo) if normalizar(p) != normalizar(q)]
    assert not distintos, f"{len(distintos)} perfumes con contenido distinto, p. ej. {distintos[:5]}"
    print(f"{RUTA_CATALOGO.name} ya existía y coincide (mismos ids, orden y contenido).")
else:
    RUTA_CATALOGO.parent.mkdir(exist_ok=True)
    with open(RUTA_CATALOGO, "w", encoding="utf-8") as f:
        for p in catalogo:
            f.write(json.dumps(p, ensure_ascii=False) + "\n")
    print(f"Guardado {RUTA_CATALOGO}")
