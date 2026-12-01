"""Mide el motor Python (opciones B/C): arranque en frío, consulta en caliente y
concordancia con los golden tests. Uso: python bench/bench_py.py"""

import time

t0 = time.perf_counter()
import json  # noqa: E402
import sys  # noqa: E402

import numpy as np  # noqa: E402

t_numpy = time.perf_counter() - t0
sys.path.insert(0, str(__import__("pathlib").Path(__file__).parent))
from runtime_py import ART, Motor  # noqa: E402

t1 = time.perf_counter()
motor = Motor()
t_carga = time.perf_counter() - t1
golden = json.loads((ART / "golden.json").read_text(encoding="utf-8"))["casos"]
cuest = [c for c in golden if c["tipo"] == "cuestionario"]
parec = [c for c in golden if c["tipo"] == "parecidos"]

t2 = time.perf_counter()
motor.recomendar(cuest[0]["resp"])
t_primera = time.perf_counter() - t2


def medir(fn, casos):
    tiempos, iguales = [], 0
    for c in casos:
        t = time.perf_counter()
        r = fn(c)
        tiempos.append((time.perf_counter() - t) * 1000)
        iguales += r == c["esperado"]
    return np.median(tiempos), np.percentile(tiempos, 95), iguales


for c in cuest:
    c["esperado"] = c["top10"]
res_c = medir(lambda c: motor.recomendar(c["resp"]), cuest)
for c in cuest:
    c["esperado"] = c["secciones"]
res_s = medir(lambda c: motor.secciones(c["resp"]), cuest)
for c in parec:
    c["esperado"] = c["top10"]
res_p = medir(lambda c: motor.parecidos(c["fila"]), parec)

print(json.dumps({
    "motor": "python", "import_numpy_ms": round(t_numpy * 1000, 1),
    "carga_artefactos_ms": round(t_carga * 1000, 1), "primera_consulta_ms": round(t_primera * 1000, 1),
    "cuestionario_top10": {"mediana_ms": round(res_c[0], 2), "p95_ms": round(res_c[1], 2),
                           "iguales": f"{res_c[2]}/{len(cuest)}"},
    "cuestionario_secciones": {"mediana_ms": round(res_s[0], 2), "p95_ms": round(res_s[1], 2),
                               "iguales": f"{res_s[2]}/{len(cuest)}"},
    "parecidos": {"mediana_ms": round(res_p[0], 2), "p95_ms": round(res_p[1], 2),
                  "iguales": f"{res_p[2]}/{len(parec)}"},
}, ensure_ascii=False))
