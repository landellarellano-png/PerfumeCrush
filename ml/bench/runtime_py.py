"""Motor mínimo en Python que solo lee web/public/data/ (prototipo de las opciones B y C).

Replica la puntuación de src/perfumecrush/cuestionario.py sin pandas ni el dataset.
Desempate: por índice de fila (orden estable).
"""

import json
from pathlib import Path

import numpy as np

ART = Path(__file__).resolve().parents[2] / "web" / "public" / "data"
GOLDEN = Path(__file__).resolve().parents[2] / "web" / "tests" / "golden.json"


class Motor:
    def __init__(self, carpeta=ART):
        self.m = json.loads((carpeta / "manifest.json").read_text(encoding="utf-8"))
        buf = (carpeta / "modelo.bin").read_bytes()
        self.a = {k: np.frombuffer(buf, dtype=np.dtype(v["dtype"]).newbyteorder("<"),
                                   count=int(np.prod(v["shape"])), offset=v["offset"]
                                   ).reshape(v["shape"])
                  for k, v in self.m["arrays"].items()}
        a = self.a
        self.n, self.d = self.m["n"], self.m["d"]
        self.starts_ab = a["ab_indptr"][:-1].astype(np.int64)
        self.starts_acc = a["acc_indptr"][:-1].astype(np.int64)
        self.fam_idx = {F: i for i, F in enumerate(self.m["familias"])}

    # ----------------------------------------------------------- utilidades
    def fila_densa(self, f):
        a = self.a
        v = np.zeros(self.d, dtype=np.float32)
        ini, fin = a["ab_indptr"][f], a["ab_indptr"][f + 1]
        v[a["ab_indices"][ini:fin]] = a["ab_data"][ini:fin]
        return v

    def similitud(self, u):
        """AB @ u con AB disperso (CSR)."""
        a = self.a
        return np.add.reduceat(a["ab_data"] * u[a["ab_indices"]], self.starts_ab)

    def top(self, score, k, max_col):
        orden = np.argsort(-score, kind="stable")  # empates -> menor índice primero
        col, conteo, out = self.a["coleccion"], {}, []
        for f in orden:
            if not np.isfinite(score[f]):
                break
            c = col[f]
            if conteo.get(c, 0) < max_col:
                conteo[c] = conteo.get(c, 0) + 1
                out.append(int(f))
                if len(out) == k:
                    break
        return out

    # ----------------------------------------------------- "parecidos a uno"
    def parecidos(self, f, k=10):
        s = self.similitud(self.fila_densa(f)).astype(np.float64)
        s[f] = -np.inf
        return [int(x) for x in np.argsort(-s, kind="stable")[:k]]

    # ---------------------------------------------------------- cuestionario
    def puntuar(self, resp):
        a, m, p = self.a, self.m, self.m["pesos"]
        partes = []
        if resp.get("familias_gustan"):
            idx = [self.fam_idx[F] for F in resp["familias_gustan"]]
            partes.append(np.float32(p["w_fam"]) * a["prototipos"][idx].mean(axis=0))
        if resp.get("anclas"):
            partes.append(np.float32(p["w_anc"]) *
                          np.mean([self.fila_densa(f) for f in resp["anclas"]], axis=0))
        u = np.sum(partes, axis=0)
        u = (u / np.linalg.norm(u)).astype(np.float32)
        sim = self.similitud(u).astype(np.float64)

        # Rechazo: máximo strength/100 entre acordes de familias rechazadas
        cols = [c for F in resp.get("familias_rechazo") or []
                for c in m["familia_columnas"][self.fam_idx[F]]]
        if cols:
            vals = np.where(np.isin(a["acc_indices"], cols), a["acc_strength"], 0)
            rej = np.maximum.reduceat(vals, self.starts_acc) / 100.0
        else:
            rej = np.zeros(self.n)

        comp = []
        if resp.get("temporadas"):
            idx = [m["temporadas"].index(t) for t in resp["temporadas"]]
            comp.append(a["frac_temporada"][:, idx].astype(np.float64).sum(axis=1))
        if resp.get("momento"):
            comp.append(a["frac_momento"][:, m["momentos"].index(resp["momento"])].astype(np.float64))
        if resp.get("intensidad"):
            obj = m["objetivo_intensidad"][resp["intensidad"]]
            comp.append(1 - np.abs(a["sillage_norm"].astype(np.float64) - obj))
        ctx = np.mean(comp, axis=0) if comp else np.zeros(self.n)

        score = (sim + p["lambda_ctx"] * ctx - p["lambda_rej"] * rej
                 + p["lambda_q"] * a["calidad"].astype(np.float64))

        ok = rej < m["umbral_rechazo_duro"]
        if resp["genero"] == "femenino":
            ok &= a["genero"] != 1
        elif resp["genero"] == "masculino":
            ok &= a["genero"] != 0
        for f in resp.get("anclas") or []:
            ok[f] = False
            ok &= a["coleccion"] != a["coleccion"][f]   # excluir la colección del ancla
        score[~ok] = -np.inf
        return score

    def recomendar(self, resp, k=10):
        return self.top(self.puntuar(resp), k, self.m["max_por_coleccion"])

    def secciones(self, resp, k=5):
        score = self.puntuar(resp)
        niv, col, maxc = self.a["nivel_popularidad"], self.a["coleccion"], self.m["max_por_coleccion"]
        out = {s: [] for s in self.m["secciones"]}
        conteo = {}
        for f in np.argsort(-score, kind="stable"):
            if not np.isfinite(score[f]) or all(len(v) == k for v in out.values()):
                break
            for s, nivel in self.m["secciones"].items():
                if niv[f] == nivel and len(out[s]) < k and conteo.get(col[f], 0) < maxc:
                    conteo[col[f]] = conteo.get(col[f], 0) + 1
                    out[s].append(int(f))
        return out
