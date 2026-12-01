"""Perfiles simulados para evaluar el cuestionario (docs/diseno_cuestionario.md §5).

A partir de un perfume objetivo t se generan las respuestas que daría alguien a
quien le encanta t. Verdad de campo: G = {t} ∪ relevantes(t) (sin el ancla).
"""

import numpy as np
import pandas as pd

from perfumecrush.cuestionario import FAMILIAS, TEMPORADAS

UMBRAL_FAMILIA_GUSTA = 0.5    # acordes de t con strength >= 50
MAX_FAMILIAS_GUSTAN = 3
UMBRAL_TEMPORADA = 0.25       # temporadas con >= 25 % de los votos de t
P_TEMPORADA_ALEATORIA = 0.3   # ruido nivel 1


def _familias_de(rec, t, umbral):
    """Familias de los acordes de t con strength >= umbral, de mayor a menor."""
    fila = rec.X[t]
    fams = []
    for j in np.argsort(-fila):
        if fila[j] < umbral:
            break
        F = rec.acorde_a_familia.get(rec.acordes[j])
        if F and F not in fams:
            fams.append(F)
    return fams


def simular_perfil(rec, t, rng, ruido=0, ancla=None):
    """Respuestas simuladas para el objetivo t. Devuelve None si t no tiene familias."""
    gustan = _familias_de(rec, t, UMBRAL_FAMILIA_GUSTA)[:MAX_FAMILIAS_GUSTAN]
    if not gustan:  # respaldo: la familia del acorde mapeado más fuerte
        gustan = _familias_de(rec, t, 1e-9)[:1]
    if not gustan:
        return None

    # Rechazadas: 1–2 familias sin ningún acorde en t, sorteadas por frecuencia
    presentes = set(_familias_de(rec, t, 1e-9))
    candidatas = [F for F in FAMILIAS if F not in presentes]
    rechazo = []
    if candidatas:
        frec = np.array([(rec.X[:, rec.cols_familia[F]] > 0).any(axis=1).sum()
                         for F in candidatas], dtype=float)
        n = min(int(rng.integers(1, 3)), len(candidatas))
        rechazo = list(rng.choice(candidatas, size=n, replace=False, p=frec / frec.sum()))

    temporadas = [TEMPORADAS[i] for i in np.flatnonzero(rec.frac_temporada[t] >= UMBRAL_TEMPORADA)]
    if not temporadas:
        temporadas = [TEMPORADAS[int(rec.frac_temporada[t].argmax())]]
    momento = ["day", "night"][int(rec.frac_momento[t].argmax())]
    terciles = np.quantile(rec.sillage_norm, [1 / 3, 2 / 3])
    intensidad = ["suave", "moderada", "intensa"][int(np.searchsorted(terciles, rec.sillage_norm[t]))]
    genero = {"female": "femenino", "male": "masculino"}.get(rec.genero[t], "indiferente")

    if ruido >= 1:
        # La persona olvida una familia y añade otra que no corresponde
        if len(gustan) > 1:
            gustan.pop(int(rng.integers(len(gustan))))
        otras = [F for F in FAMILIAS if F not in gustan and F not in rechazo]
        gustan.append(str(rng.choice(otras)))
        if rng.random() < P_TEMPORADA_ALEATORIA:
            temporadas = [str(rng.choice(TEMPORADAS))]

    return {"genero": genero, "familias_gustan": gustan,
            "familias_rechazo": [str(F) for F in rechazo], "temporadas": temporadas,
            "momento": momento, "intensidad": intensidad,
            "anclas": [ancla] if ancla is not None else []}


def generar_perfiles(rec, verdad, filas, escenario, ruido, semilla=42):
    """Lista de (t, respuestas, G, relevantes sin t). Escenario 'A' sin anclas,
    'B' con 1 ancla = un relevante de t al azar (se quita de la verdad)."""
    rng = np.random.default_rng(semilla)
    perfiles, omitidos = [], 0
    for t in filas:
        rel = set(verdad[t])
        ancla = None
        if escenario == "B":
            ancla = int(rng.choice(sorted(rel)))
            rel.discard(ancla)
        resp = simular_perfil(rec, t, rng, ruido, ancla)
        if resp is None:
            omitidos += 1
            continue
        perfiles.append((t, resp, rel | {t}, rel))
    return perfiles, omitidos


def evaluar_perfiles(recomendar, rec, perfiles, k=10):
    """Métricas por perfil. `recomendar(resp, k)` -> lista de filas."""
    gente = rec.df["people"].to_numpy()
    marca = rec.df["brand"].to_numpy()
    registros = []
    for t, resp, G, rel in perfiles:
        top = recomendar(resp, k)
        aciertos_G = len(G.intersection(top))
        rej = rec.rechazo(resp)[top]
        idx_t = [TEMPORADAS.index(s) for s in resp["temporadas"]]
        viol_genero = ((resp["genero"] == "femenino") & (rec.genero[top] == "male")) | \
                      ((resp["genero"] == "masculino") & (rec.genero[top] == "female"))
        registros.append({
            "t": t,
            "hit@10 (G)": float(aciertos_G > 0),
            "recall@10 (G)": aciertos_G / min(len(G), k),
            "recall@10 (rel sin t)": len(rel.intersection(top)) / min(len(rel), k),
            "% top con rechazado>=50": float((rej >= 0.5).mean()),
            "% top género excluido": float(viol_genero.mean()),
            "encaje temporada": float(rec.frac_temporada[top][:, idx_t].sum(axis=1).mean()),
            "marcas distintas": len(set(marca[top])),
            "mediana people": float(np.median(gente[top])),
        })
    return pd.DataFrame(registros).set_index("t")
