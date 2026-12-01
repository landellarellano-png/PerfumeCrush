# %% [markdown]
# # Demo del cuestionario: secciones "Populares" y "Fuera del radar" con etiquetas
# Pesos finales (Exp 5a/5b). Cambia `resp` para probar otros perfiles.

# %%
from perfumecrush.cuestionario import (FAMILIAS, PESOS_AJUSTADOS,
                                       RecomendadorCuestionario)
from perfumecrush.evaluacion import cargar_catalogo, representacion_final

df, id_a_fila = cargar_catalogo()
rec = RecomendadorCuestionario(df, *representacion_final(df))
print("Familias disponibles:", list(FAMILIAS))

# %%
resp = {"genero": "femenino", "familias_gustan": ["dulce / gourmand", "floral blanca"],
        "familias_rechazo": ["cuero / ahumada"], "temporadas": ["winter", "autumn"],
        "momento": "night", "intensidad": "intensa", "anclas": []}


def mostrar(resp):
    for seccion, filas in rec.recomendar_por_secciones(resp, pesos=PESOS_AJUSTADOS).items():
        print(f"\n== {seccion.capitalize()} ==")
        for f in filas:
            etiqueta = rec.etiqueta(f)
            extra = f"  [{etiqueta}]" if etiqueta else ""
            print(f"  {df.at[f, 'brand']} - {df.at[f, 'name']} "
                  f"({int(df.at[f, 'people'])} votos){extra}")


mostrar(resp)

# %%
# Segundo ejemplo: masculino, fresco/cítrico, verano, de día, con un perfume ancla
ancla = int(id_a_fila[df.loc[df["slug"] == "Dior/Sauvage", "id"].iloc[0]])
mostrar({"genero": "masculino", "familias_gustan": ["cítrica", "aromática"],
         "familias_rechazo": ["dulce / gourmand"], "temporadas": ["summer", "spring"],
         "momento": "day", "intensidad": "moderada", "anclas": [ancla]})
