"""Piezas comunes: catálogo, matriz de acordes, verdad de campo, partición y evaluador.

Las reglas del evaluador son las de CLAUDE.md (ver Exp 0 en EXPERIMENTS.md).
"""

import json
from pathlib import Path

import numpy as np
import pandas as pd

RAIZ = Path(__file__).resolve().parents[2]
RUTA_CATALOGO = RAIZ / "data" / "perfumes_final.jsonl"
RUTA_SPLIT = RAIZ / "data" / "split.json"

MIN_VOTOS = 20
MIN_RELEVANTES = 3
K = 10


# ---------------------------------------------------------------- catálogo
def cargar_catalogo():
    """Devuelve (df, id_a_fila). id_a_fila: id de Fragrantica -> fila."""
    df = pd.read_json(RUTA_CATALOGO, lines=True).reset_index(drop=True)
    assert df["id"].is_unique, "Hay ids repetidos"
    id_a_fila = pd.Series(df.index.values, index=df["id"].values)
    return df, id_a_fila


def matriz_acordes(df):
    """Matriz (perfumes x acordes) con strength/100, sin normalizar."""
    acordes = sorted({a["name"] for lista in df["accords"] for a in lista})
    col = {nombre: j for j, nombre in enumerate(acordes)}
    X = np.zeros((len(df), len(acordes)), dtype=np.float32)
    for i, lista in enumerate(df["accords"]):
        for a in lista:
            X[i, col[a["name"]]] = a["strength"] / 100
    return X, acordes


def normalizar_filas(X):
    """Norma L2 = 1 por fila, para que coseno = producto punto."""
    return X / np.linalg.norm(X, axis=1, keepdims=True)


def recomendador_coseno(X_norm):
    """Crea un recomendador: top k por coseno sobre X_norm, sin el propio."""
    def recomendar(fila, k):
        sims = X_norm @ X_norm[fila]
        sims[fila] = -np.inf
        top = np.argpartition(-sims, k)[:k]
        return top[np.argsort(-sims[top])]
    return recomendar


# ---------------------------------------------------------- verdad de campo
def construir_verdad(df, id_a_fila):
    """{fila: set(filas relevantes)} solo para perfumes con >= MIN_RELEVANTES."""
    ids_catalogo = set(df["id"])
    verdad = {}
    for fila in range(len(df)):
        pid = df.at[fila, "id"]
        rel = {
            int(id_a_fila[r["id"]])
            for r in df.at[fila, "similar"]["reminds_me_of"]
            if r["up_votes"] > r["down_votes"]
            and r["up_votes"] + r["down_votes"] >= MIN_VOTOS
            and r["id"] in ids_catalogo
            and r["id"] != pid
        }
        if len(rel) >= MIN_RELEVANTES:
            verdad[fila] = rel
    return verdad


# ---------------------------------------------------------------- partición
def cargar_split(id_a_fila, parte):
    """Filas de la parte pedida ('desarrollo' o 'prueba') según data/split.json."""
    split = json.loads(RUTA_SPLIT.read_text(encoding="utf-8"))
    return [int(id_a_fila[i]) for i in split[parte]]


# ---------------------------------------------------------------- evaluador
def evaluar_por_perfume(recomendador, verdad, filas, k=K):
    """Hit y recall@k de cada perfume consultado (para bootstrap pareado)."""
    registros = []
    for fila in filas:
        rel = verdad[fila]
        top = list(recomendador(fila, k))[:k]
        assert fila not in top, "El recomendador devolvió el propio perfume"
        aciertos = len(rel.intersection(top))
        registros.append({
            "fila": fila,
            f"hit_rate@{k}": float(aciertos > 0),
            f"recall@{k}": aciertos / min(len(rel), k),  # techo alcanzable = 1
        })
    return pd.DataFrame(registros).set_index("fila")


def evaluar(recomendador, verdad, filas, k=K):
    """Promedios de hit rate@k y recall@k sobre las filas dadas."""
    return evaluar_por_perfume(recomendador, verdad, filas, k).mean().to_dict()
