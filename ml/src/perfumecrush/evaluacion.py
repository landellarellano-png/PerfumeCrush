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


# ------------------------------------------------------------ ponderación
def idf_suavizado(X):
    """idf = ln((1 + N) / (1 + df)) + 1, con df = filas donde la columna es > 0."""
    doc_freq = (X > 0).sum(axis=0)
    return np.log((1 + X.shape[0]) / (1 + doc_freq)) + 1


# ------------------------------------------------------- bootstrap pareado
def bootstrap_pareado(por_base, por_nuevo, n_remuestreos=1000, semilla=42):
    """IC 95 % de la diferencia media (nuevo - base) remuestreando perfumes.

    por_base y por_nuevo: salidas de evaluar_por_perfume sobre las mismas filas.
    """
    assert (por_base.index == por_nuevo.index).all()
    rng = np.random.default_rng(semilla)
    dif = (por_nuevo - por_base).to_numpy()
    idx = rng.integers(0, len(dif), size=(n_remuestreos, len(dif)))
    dif_boot = dif[idx].mean(axis=1)
    return pd.DataFrame({
        "diferencia": dif.mean(axis=0),
        "IC95 inferior": np.percentile(dif_boot, 2.5, axis=0),
        "IC95 superior": np.percentile(dif_boot, 97.5, axis=0),
        "fracción remuestreos <= 0": (dif_boot <= 0).mean(axis=0),
    }, index=por_base.columns)


# ------------------------------------------------------------------ notas
def _pesos_notas(notas):
    """{slug: weight/100}: niveles + lista plana; repetidas -> máximo;
    si todos los pesos son 0, cada nota vale 1 (presencia)."""
    todas = [n for nivel in ("top", "middle", "base")
             for n in notas["tiered"].get(nivel) or []]
    todas += notas.get("flat") or []
    pesos = {}
    for n in todas:
        pesos[n["slug"]] = max(pesos.get(n["slug"], 0), n["weight"] / 100)
    if pesos and all(p == 0 for p in pesos.values()):
        pesos = {s: 1.0 for s in pesos}
    return pesos


def matriz_notas(df):
    """Matriz (perfumes x notas) con las reglas de Exp 2, sin IDF ni normalizar."""
    pesos_por_perfume = df["notes"].apply(_pesos_notas)
    notas = sorted({s for p in pesos_por_perfume for s in p})
    col = {s: j for j, s in enumerate(notas)}
    M = np.zeros((len(df), len(notas)), dtype=np.float32)
    for i, p in enumerate(pesos_por_perfume):
        for s, w in p.items():
            M[i, col[s]] = w
    return M, notas


# ------------------------------------------------- representación final
def representacion_final(df, min_df_acordes=5, beta=1.0):
    """Modelo validado en Exp 3: [acordes IDF (df >= 5), beta * notas IDF], normalizado.

    Devuelve (AB, X1b, acordes1b): AB para similitud; X1b = strength/100 de los
    acordes conservados (para reglas de rechazo); acordes1b = nombres de columnas.
    """
    X, acordes = matriz_acordes(df)
    conservar = (X > 0).sum(axis=0) >= min_df_acordes
    X1b = X[:, conservar]
    acordes1b = [a for a, c in zip(acordes, conservar) if c]
    A = normalizar_filas(X1b * idf_suavizado(X1b))
    M, _ = matriz_notas(df)
    B = normalizar_filas(M * idf_suavizado(M))
    AB = normalizar_filas(np.hstack([A, beta * B]).astype(np.float32))
    return AB, X1b, acordes1b
