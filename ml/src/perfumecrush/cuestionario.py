"""Recomendador del cuestionario (diseño en docs/diseno_cuestionario.md).

score(p) = sim(p) + λ_ctx · ctx(p) − λ_rej · rej(p) + λ_q · q(p)
con filtros duros (género, acorde rechazado con strength >= 50, anclas) y
máximo 2 perfumes por colección en el top final.

Formato de las respuestas (dict):
    genero:            "femenino" | "masculino" | "indiferente"
    familias_gustan:   lista de nombres de FAMILIAS (1–3)
    familias_rechazo:  lista de nombres de FAMILIAS (0–3)
    temporadas:        lista de claves de `seasons`: winter, spring, summer, autumn
    momento:           "day" | "night" | None (ambos)
    intensidad:        "suave" | "moderada" | "intensa" | None
    anclas:            lista de filas del catálogo (0–3)
"""

import numpy as np
import pandas as pd

from perfumecrush.evaluacion import normalizar_filas

# 13 familias -> acordes (todos con df >= 5). Confirmado por el usuario.
FAMILIAS = {
    "cítrica": ["citrus"],
    "fresca / acuática": ["fresh", "aquatic", "marine", "ozonic", "salty", "mineral"],
    "verde / herbal": ["green", "herbal", "mossy", "conifer", "terpenic", "camphor"],
    "aromática": ["aromatic", "lavender", "fresh spicy", "anis"],
    "floral": ["floral", "rose", "violet", "iris", "yellow floral"],
    "floral blanca": ["white floral", "tuberose"],
    "frutal": ["fruity", "tropical", "cherry", "coconut"],
    "dulce / gourmand": ["sweet", "vanilla", "caramel", "honey", "cacao", "chocolate",
                         "coffee", "almond", "nutty", "lactonic", "gourmand"],
    "especiada": ["warm spicy", "soft spicy", "cinnamon"],
    "ámbar / oriental": ["amber", "balsamic", "beeswax"],
    "amaderada": ["woody", "oud", "patchouli", "earthy"],
    "cuero / ahumada": ["leather", "smoky", "tobacco", "animalic"],
    "almizclada / polvosa": ["musky", "powdery", "aldehydic", "soapy"],
}

TEMPORADAS = ["winter", "spring", "summer", "autumn"]
OBJETIVO_INTENSIDAD = {"suave": 0.2, "moderada": 0.5, "intensa": 0.8}
UMBRAL_RECHAZO_DURO = 0.5   # strength >= 50 -> se excluye
MAX_POR_COLECCION = 2
# Excluir de los resultados toda la colección de cada ancla (p. ej. ancla Sauvage ->
# fuera Sauvage EDP, Elixir...). Exp 4–6 se calcularon SIN esta regla.
EXCLUIR_COLECCION_ANCLA = True

# Secciones de resultados por tercil de popularidad (`people`) del catálogo.
# "Fuera del radar" = tercio menos votado (no es "nicho": incluye marcas masivas).
SECCIONES = {"populares": 2, "fuera del radar": 0}

# Marca conocida = entre las N marcas con más votos totales en el catálogo
# (top 100 ≈ 11 % de las marcas y 75 % de todos los votos)
N_MARCAS_CONOCIDAS = 100
ETIQUETA_MARCA_CONOCIDA = "Marca conocida, pocas reseñas"

PESOS_INICIALES = {"w_fam": 1.0, "w_anc": 1.0,
                   "lambda_ctx": 0.3, "lambda_rej": 0.5, "lambda_q": 0.05}

# Elegidos en Exp 5a (rejilla en ajuste; criterio recall@10 de relevantes sin t)
PESOS_AJUSTADOS = {"w_fam": 1.0, "w_anc": 1.0,
                   "lambda_ctx": 0.3, "lambda_rej": 0.25, "lambda_q": 0.1}


class RecomendadorCuestionario:
    def __init__(self, df, AB, X1b, acordes1b,
                 excluir_coleccion_ancla=EXCLUIR_COLECCION_ANCLA):
        self.df = df
        self.excluir_coleccion_ancla = excluir_coleccion_ancla
        self.AB = AB
        self.X = X1b  # strength/100 por acorde (para rechazo)
        col = {a: j for j, a in enumerate(acordes1b)}
        self.cols_familia = {F: [col[a] for a in accs] for F, accs in FAMILIAS.items()}
        acorde_a_familia = {a: F for F, accs in FAMILIAS.items() for a in accs}
        self.acorde_a_familia = acorde_a_familia
        self.acordes = acordes1b

        # Prototipo de familia: media de AB de los perfumes cuyo acorde dominante
        # pertenece a la familia (no usa votos de reminds_me_of)
        dominante = np.array([acorde_a_familia.get(acordes1b[j])
                              for j in X1b.argmax(axis=1)], dtype=object)
        self.familia_dominante = dominante
        self.n_por_familia = {F: int((dominante == F).sum()) for F in FAMILIAS}
        self.prototipos = {F: normalizar_filas(AB[dominante == F].mean(axis=0, keepdims=True))[0]
                           for F in FAMILIAS}

        # Contexto: fracción de votos por temporada y momento; sillage en [0, 1]
        est = pd.DataFrame(list(df["seasons"]))[TEMPORADAS].to_numpy(dtype=float)
        self.frac_temporada = est / np.maximum(est.sum(axis=1, keepdims=True), 1)
        dia = pd.DataFrame(list(df["daypart"]))[["day", "night"]].to_numpy(dtype=float)
        self.frac_momento = dia / np.maximum(dia.sum(axis=1, keepdims=True), 1)
        sill = df["sillage"].apply(lambda d: d["average"]).to_numpy(dtype=float)
        self.sillage_norm = (sill - 1) / 3

        self.genero = df["gender"].to_numpy()
        # Colección nula = su propia colección
        self.coleccion = np.where(df["collection"].isna(),
                                  "__" + df["id"].astype(str), df["collection"].astype(str))

        # Calidad: rating bayesiano reescalado a [0, 1]
        rating = df["rating"].apply(lambda d: d["average"]).to_numpy(dtype=float)
        gente = df["people"].to_numpy(dtype=float)
        C, m = np.nanmean(rating), np.median(gente)
        bayes = (gente * rating + m * C) / (gente + m)
        self.calidad = (bayes - bayes.min()) / (bayes.max() - bayes.min())

        # Nivel de popularidad por tercil de `people` en el catálogo: 0 bajo, 1 medio, 2 alto
        cortes = np.quantile(gente, [1 / 3, 2 / 3])
        self.cortes_popularidad = cortes
        self.nivel_popularidad = np.searchsorted(cortes, gente, side="right")

        # Marca conocida: top N marcas por suma de `people` en el catálogo
        votos_marca = df.groupby("brand")["people"].sum().sort_values(ascending=False)
        conocidas = set(votos_marca.index[:N_MARCAS_CONOCIDAS])
        self.marca_conocida = df["brand"].isin(conocidas).to_numpy()

    # ---------------------------------------------------------------- partes
    def vector_usuario(self, resp, pesos):
        partes = []
        if resp.get("familias_gustan"):
            partes.append(pesos["w_fam"] * np.mean(
                [self.prototipos[F] for F in resp["familias_gustan"]], axis=0))
        if resp.get("anclas"):
            partes.append(pesos["w_anc"] * self.AB[resp["anclas"]].mean(axis=0))
        u = np.sum(partes, axis=0)
        return u / np.linalg.norm(u)

    def rechazo(self, resp):
        """Máximo strength/100 entre los acordes de las familias rechazadas."""
        cols = [c for F in resp.get("familias_rechazo") or [] for c in self.cols_familia[F]]
        if not cols:
            return np.zeros(len(self.df))
        return self.X[:, cols].max(axis=1)

    def contexto(self, resp):
        """Media de los componentes de contexto que el usuario respondió."""
        comp = []
        if resp.get("temporadas"):
            idx = [TEMPORADAS.index(t) for t in resp["temporadas"]]
            comp.append(self.frac_temporada[:, idx].sum(axis=1))
        if resp.get("momento"):
            comp.append(self.frac_momento[:, ["day", "night"].index(resp["momento"])])
        if resp.get("intensidad"):
            objetivo = OBJETIVO_INTENSIDAD[resp["intensidad"]]
            comp.append(1 - np.abs(self.sillage_norm - objetivo))
        return np.mean(comp, axis=0) if comp else np.zeros(len(self.df))

    def permitidos(self, resp, rej):
        """Filtros duros: género, rechazo fuerte, anclas (y su colección)."""
        ok = np.ones(len(self.df), dtype=bool)
        if resp["genero"] == "femenino":
            ok &= self.genero != "male"
        elif resp["genero"] == "masculino":
            ok &= self.genero != "female"
        ok &= rej < UMBRAL_RECHAZO_DURO
        for a in resp.get("anclas") or []:
            ok[a] = False
            if self.excluir_coleccion_ancla:
                ok &= self.coleccion != self.coleccion[a]
        return ok

    def top_con_tope_coleccion(self, score, k, preseleccion=300):
        """Top k por score, con máximo MAX_POR_COLECCION por colección.

        Por velocidad, primero ordena solo los `preseleccion` mejores; si con ellos
        no se completan k (muchas colecciones repetidas), ordena todo el catálogo.
        Desempate: menor índice de fila primero (mismo contrato que web/src/motor.js).
        """
        cand = np.sort(np.argpartition(-score, preseleccion)[:preseleccion])
        top = self._recorrer(score, cand[np.argsort(-score[cand], kind="stable")], k)
        if len(top) < k:
            top = self._recorrer(score, np.argsort(-score, kind="stable"), k)
        return top

    def _recorrer(self, score, orden, k):
        conteo, top = {}, []
        for f in orden:
            if not np.isfinite(score[f]):
                break
            c = self.coleccion[f]
            if conteo.get(c, 0) < MAX_POR_COLECCION:
                conteo[c] = conteo.get(c, 0) + 1
                top.append(int(f))
                if len(top) == k:
                    break
        return top

    # ------------------------------------------------------------ públicos
    def componentes(self, resp, pesos=None):
        """Términos que no dependen de los λ (se reutilizan en la rejilla de pesos)."""
        pesos = pesos or PESOS_INICIALES
        rej = self.rechazo(resp)
        return {"sim": self.AB @ self.vector_usuario(resp, pesos),
                "ctx": self.contexto(resp), "rej": rej, "q": self.calidad,
                "permitidos": self.permitidos(resp, rej)}

    @staticmethod
    def combinar(c, pesos):
        score = (c["sim"] + pesos["lambda_ctx"] * c["ctx"]
                 - pesos["lambda_rej"] * c["rej"] + pesos["lambda_q"] * c["q"])
        score[~c["permitidos"]] = -np.inf
        return score

    def puntuar(self, resp, pesos=None):
        pesos = pesos or PESOS_INICIALES
        return self.combinar(self.componentes(resp, pesos), pesos)

    def recomendar(self, resp, k=10, pesos=None):
        return self.top_con_tope_coleccion(self.puntuar(resp, pesos), k)

    def recomendar_por_secciones(self, resp, k_por_seccion=5, pesos=None):
        """Top por secciones de popularidad, recorriendo el ranking una sola vez.

        El máximo por colección se aplica al conjunto de todas las secciones.
        Devuelve {nombre_sección: [filas]} en orden de score.
        """
        score = self.puntuar(resp, pesos)
        conteo = {}
        out = {nombre: [] for nombre in SECCIONES}
        llenas = 0
        for f in np.argsort(-score, kind="stable"):
            if not np.isfinite(score[f]) or llenas == len(SECCIONES):
                break
            for nombre, nivel in SECCIONES.items():
                if self.nivel_popularidad[f] == nivel and len(out[nombre]) < k_por_seccion:
                    c = self.coleccion[f]
                    if conteo.get(c, 0) < MAX_POR_COLECCION:
                        conteo[c] = conteo.get(c, 0) + 1
                        out[nombre].append(int(f))
                        llenas += len(out[nombre]) == k_por_seccion
        return out

    def etiqueta(self, fila):
        """Etiqueta para mostrar junto al perfume (None si no aplica)."""
        if self.nivel_popularidad[fila] == 0 and self.marca_conocida[fila]:
            return ETIQUETA_MARCA_CONOCIDA
        return None

    def recomendar_popular(self, resp, k=10):
        """Línea base: los más votados (people), filtrando solo por género y anclas."""
        score = self.df["people"].to_numpy(dtype=float).copy()
        sin_rechazo = np.zeros(len(self.df))
        score[~self.permitidos(resp, sin_rechazo)] = -np.inf
        return self.top_con_tope_coleccion(score, k)
