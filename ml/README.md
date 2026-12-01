# ml/ — modelo de referencia en Python

Todo lo que entrena, evalúa y exporta el modelo de PerfumeCrush. Es la **fuente de verdad**:
la web (`../web/`) solo consume los artefactos que genera `scripts/build_artifacts.py` y debe
reproducir sus resultados exactos (golden tests).

| Carpeta | Contenido |
|---|---|
| `src/perfumecrush/` | Código reutilizable: catálogo, vectores, evaluador, cuestionario, simulador |
| `scripts/` | Un script por paso o experimento (celdas `# %%`) |
| `bench/` | Prototipos y mediciones de ARCHITECTURE.md |
| `docs/` | Diseño del cuestionario |
| `data/` | Crudo, catálogo, particiones y resultados (**no** se sube a git) |

Uso (desde esta carpeta):

```
uv sync
uv run python scripts/crear_catalogo.py      # requiere data/crudo/perfumes.jsonl
uv run python scripts/build_artifacts.py     # escribe ../web/public/data y ../web/tests/golden.json
```

Experimentos y resultados: `../EXPERIMENTS.md`. Datos y licencia: `../README.md`.
