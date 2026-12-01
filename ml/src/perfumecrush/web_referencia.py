"""Referencia en Python de lo que sirve la web (contrato de web/src/motor.js).

Genera los resultados esperados de los golden tests. Si cambia algo aquí, hay que
regenerar artefactos y golden (scripts/build_artifacts.py) y la web debe volver a
pasar `npm test` al 100 %.

Reglas (CLAUDE.md):
- "Parecidos a uno": sin el propio perfume, sin su colección, máx. 2 por colección;
  aparte, "otras versiones de esta línea" (resto de su colección).
- Cuestionario: RecomendadorCuestionario con pesos ajustados (Exp 5a) y exclusión de la
  colección del ancla (Exp 7).
- Desempate siempre por menor índice de fila.
"""

import numpy as np

from perfumecrush.cuestionario import (FAMILIAS, MAX_POR_COLECCION, PESOS_AJUSTADOS,
                                       TEMPORADAS, RecomendadorCuestionario)
from perfumecrush.evaluacion import matriz_notas

K = 10
K_SECCION = 5

# Traducción de los 70 acordes con df >= 5 (la interfaz va en español; CLAUDE.md)
ACORDES_ES = {
    "woody": "amaderado", "sweet": "dulce", "powdery": "atalcado", "citrus": "cítrico",
    "aromatic": "aromático", "fruity": "afrutado", "warm spicy": "especiado cálido",
    "fresh spicy": "especiado fresco", "amber": "ámbar", "vanilla": "vainilla",
    "floral": "floral", "musky": "almizclado", "white floral": "floral blanco",
    "fresh": "fresco", "green": "verde", "rose": "rosa", "balsamic": "balsámico",
    "earthy": "terroso", "animalic": "animálico", "soft spicy": "especiado suave",
    "patchouli": "pachulí", "leather": "cuero", "iris": "iris", "lavender": "lavanda",
    "aquatic": "acuático", "lactonic": "lactónico", "tropical": "tropical",
    "smoky": "ahumado", "herbal": "herbal", "violet": "violeta",
    "yellow floral": "floral amarillo", "oud": "oud", "ozonic": "ozónico",
    "nutty": "a frutos secos", "mossy": "musgoso", "caramel": "caramelo",
    "tuberose": "tuberosa", "cinnamon": "canela", "almond": "almendra", "coconut": "coco",
    "tobacco": "tabaco", "marine": "marino", "honey": "miel", "aldehydic": "aldehídico",
    "salty": "salado", "cacao": "cacao", "coffee": "café", "cherry": "cereza",
    "rum": "ron", "metallic": "metálico", "chocolate": "chocolate", "conifer": "conífera",
    "soapy": "jabonoso", "anis": "anís", "savory": "umami", "sour": "ácido",
    "bitter": "amargo", "whiskey": "whisky", "camphor": "alcanforado",
    "mineral": "mineral", "terpenic": "terpénico", "Champagne": "champán",
    "beeswax": "cera de abejas", "cannabis": "cannabis", "alcohol": "alcohólico",
    "sand": "arena", "vodka": "vodka", "coca-cola": "cola", "gourmand": "gourmand",
    "wine": "vino",
}
TEMPORADAS_ES = {"winter": "invierno", "spring": "primavera", "summer": "verano",
                 "autumn": "otoño"}
NIVEL_A_SECCION = {2: "Populares", 0: "Fuera del radar"}
CLAVE_A_SECCION = {"populares": "Populares", "fuera del radar": "Fuera del radar"}
# Etiqueta de temporada: temporadas con >= 30 % de los votos (enteros), máx. 2
PCT_ETIQUETA_TEMPORADA = 30
MAX_TEMPORADAS_ETIQUETA = 2


def nombres_notas(df, slugs):
    """Nombre legible (primera aparición en el catálogo) de cada slug de nota."""
    nombre = {}
    for notas in df["notes"]:
        todas = [n for nivel in ("top", "middle", "base") for n in notas["tiered"].get(nivel) or []]
        for n in todas + (notas.get("flat") or []):
            nombre.setdefault(n["slug"], n["name"])
    return [nombre[s] for s in slugs]


def etiqueta_temporada(votos):
    """votos: 4 enteros en el orden de TEMPORADAS. Aritmética entera (sin redondeos)."""
    total = int(sum(votos))
    if total == 0:
        return None
    elegidas = [i for i in range(4) if int(votos[i]) * 100 >= PCT_ETIQUETA_TEMPORADA * total]
    elegidas.sort(key=lambda i: (-int(votos[i]), i))
    elegidas = elegidas[:MAX_TEMPORADAS_ETIQUETA]
    if not elegidas:
        return None
    return "Votado para " + " y ".join(TEMPORADAS_ES[TEMPORADAS[i]] for i in elegidas)


class ReferenciaWeb:
    def __init__(self, df, AB, X1b, acordes, rec=None):
        self.df = df
        self.rec = rec or RecomendadorCuestionario(df, AB, X1b, acordes)
        self.AB = AB
        self.AB64 = AB.astype(np.float64)
        self.na = len(acordes)
        self.acordes_es = [ACORDES_ES[a] for a in acordes]
        _, slugs = matriz_notas(df)
        self.notas = nombres_notas(df, slugs)
        self.ids = df["id"].to_numpy()
        self.id_a_fila = {int(i): f for f, i in enumerate(self.ids)}
        self.votos_temporada = np.array([[d[t] for t in TEMPORADAS] for d in df["seasons"]],
                                        dtype=np.int64)

    # ------------------------------------------------------------- piezas
    def no_cero(self, f):
        return np.flatnonzero(self.AB[f])

    def coincidencias(self, f, ref_vec, ref_acordes, ref_notas):
        """Acordes y notas de f que están en la referencia, por contribución descendente."""
        dims = self.no_cero(f)
        contrib = {int(j): ref_vec[j] * self.AB64[f, j] for j in dims}
        orden = lambda js: sorted(js, key=lambda j: (-contrib[j], j))
        comp_a = orden([int(j) for j in dims if j < self.na and int(j) in ref_acordes])
        comp_n = orden([int(j) for j in dims if j >= self.na and int(j) in ref_notas])
        return {
            "acordes": {"compartidos": [self.acordes_es[j] for j in comp_a],
                        "n_compartidos": len(comp_a), "total_referencia": len(ref_acordes)},
            "notas": {"compartidos": [self.notas[j - self.na] for j in comp_n],
                      "n_compartidos": len(comp_n), "total_referencia": len(ref_notas)},
        }

    def resultado(self, f, coincidencias=None):
        df, rec = self.df, self.rec
        anio = df.at[f, "year"]
        return {
            "id": int(self.ids[f]),
            "nombre": df.at[f, "name"],
            "marca": df.at[f, "brand"],
            "anio": None if anio is None or np.isnan(anio) else int(anio),
            "familia_dominante": rec.familia_dominante[f],
            "seccion": NIVEL_A_SECCION.get(int(rec.nivel_popularidad[f])),
            "etiquetas": {"marca_conocida": rec.etiqueta(f),
                          "temporada": etiqueta_temporada(self.votos_temporada[f])},
            "coincidencias": coincidencias,
        }

    def _con_tope(self, orden, valido, k):
        conteo, out = {}, []
        for f in orden:
            if not valido[f]:
                continue
            c = self.rec.coleccion[f]
            if conteo.get(c, 0) < MAX_POR_COLECCION:
                conteo[c] = conteo.get(c, 0) + 1
                out.append(int(f))
                if len(out) == k:
                    break
        return out

    # ------------------------------------------------------- "parecidos a uno"
    def similitudes(self, q):
        return self.AB64 @ self.AB64[q]

    def filas_parecidos(self, q, k=K, excluir_coleccion=True, max_por_coleccion=True):
        """Filas del top k (también lo usa Exp 7b para comparar variantes de la regla)."""
        s = self.similitudes(q)
        orden = np.argsort(-s, kind="stable")
        valido = np.ones(len(s), dtype=bool)
        valido[q] = False
        if excluir_coleccion:
            valido &= self.rec.coleccion != self.rec.coleccion[q]
        if max_por_coleccion:
            return self._con_tope(orden, valido, k), s
        return [int(f) for f in orden if valido[f]][:k], s

    def parecidos(self, id_perfume, k=K):
        q = self.id_a_fila[int(id_perfume)]
        filas, s = self.filas_parecidos(q, k)
        misma = np.flatnonzero(self.rec.coleccion == self.rec.coleccion[q])
        otras = sorted((int(f) for f in misma if f != q), key=lambda f: (-s[f], f))
        dims = self.no_cero(q)
        ref_a = {int(j) for j in dims if j < self.na}
        ref_n = {int(j) for j in dims if j >= self.na}
        coinc = lambda f: self.coincidencias(f, self.AB64[q], ref_a, ref_n)
        return {"referencia": self.resultado(q),
                "resultados": [self.resultado(f, coinc(f)) for f in filas],
                "otras_versiones": [self.resultado(f, coinc(f)) for f in otras]}

    # ----------------------------------------------------------- cuestionario
    def a_filas(self, resp):
        return {**resp, "anclas": [self.id_a_fila[int(i)] for i in resp.get("anclas") or []]}

    def cuestionario(self, resp_ids, k=K):
        resp = self.a_filas(resp_ids)
        rec, pesos = self.rec, PESOS_AJUSTADOS
        top = rec.top_con_tope_coleccion(rec.puntuar(resp, pesos), k)
        secc = rec.recomendar_por_secciones(resp, K_SECCION, pesos)
        u = rec.vector_usuario(resp, pesos).astype(np.float64)
        ref_a, ref_n = set(), set()
        for a in resp["anclas"]:
            for j in self.no_cero(a):
                (ref_a if j < self.na else ref_n).add(int(j))
        for F in resp.get("familias_gustan") or []:
            ref_a.update(int(c) for c in rec.cols_familia[F])
        coinc = lambda f: self.coincidencias(f, u, ref_a, ref_n)
        return {"resultados": [self.resultado(f, coinc(f)) for f in top],
                "secciones": {CLAVE_A_SECCION[s]: [self.resultado(f, coinc(f)) for f in fs]
                              for s, fs in secc.items()},
                "sin_ancla": not resp["anclas"]}


