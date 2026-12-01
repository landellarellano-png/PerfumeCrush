# Ideas para v2 (fuera del plan de la auditoría v1)

Mejoras grandes, funciones nuevas o cambios que tocan el modelo, los datos o el golden. Cada una
cita su evidencia (`reports/auditoria/`). Ninguna está aprobada.

## Datos y modelo (requieren regenerar artefactos y golden, y en algunos casos un experimento)
- **Duplicados del dataset** (H23, informe 04 F2). Hay 7 pares con la misma marca, nombre, año y
  género que ocupan 2 huecos del top 10; por ejemplo Pure Wonder (70500 / 77524) en el top 10 de
  Alien. Opción: deduplicar en `crear_catalogo.py` o en la referencia web y medirlo como experimento
  nuevo (afecta a la evaluación).
- **Colecciones incompletas** (F3, F4, F7):
  - una misma línea repartida en dos colecciones (Ombré Leather);
  - flankers sin colección (Salvo / Salvo Intense);
  - líneas hermanas dentro de una misma colección (Black / Velvet Orchid).

  Opción: agrupar por "nombre base" de la misma marca, con reglas y una lista revisada a mano.
- **Familia dominante poco representativa** (F6). Dylan Blue sale como "ámbar / oriental", pero 6 de
  sus 10 parecidos son cítricos. Opción: familia por suma de acordes en lugar del acorde más fuerte.
- **Reducir `modelo.bin`** (1.29 MB con brotli): float16 o cuantización, solo si los golden siguen al 100 %.

## Interfaz
- **Color de familia como acento de cada tarjeta:** probado por el informe 01 y **desaconsejado**.
  En el top 10 de Sauvage, 7 de 10 son de la misma familia, y los 13 tonos quedan a ΔE 15–17 entre
  vecinos. Si se retoma, que sea solo en el chip de familia, no en la tarjeta.
- **Dos columnas en escritorio** (H31; informe 01, propuesta 5): a 1280 px la columna se queda en
  704 px. Hay que medir el orden de lectura.
- **Jerarquía y densidad:** `<h3>` en los nombres de tarjeta y un "porqué" más corto (decisión de
  texto). La tarjeta mide 267 px de media y caben 2 por pantalla en móvil.
- **Búsqueda tolerante:** normalizar apóstrofos y guiones ("L'Homme", "Sauvage-Elixir"), tratar
  "N°5" y "No 5" como lo mismo, y no ensuciar los resultados con palabras de 1 carácter (H30).
- **Página "Cómo funciona"** (Fase 4) y **cuestionario** (Fase 3), con el flujo de ARCHITECTURE §5.

## Plataforma
- **Caché larga con nombres con hash:** `modelo.<sha>.bin` con `immutable`, y `manifest.json` e
  `index.html` con `max-age=0`. Hoy Vercel revalida en cada visita, lo cual es seguro.
- **CSP y `nosniff`** en `vercel.json` (H29), si no entran como P2 rápido en v1.
- **Prueba con lector de pantalla real** (NVDA o VoiceOver): los anuncios de los hallazgos H13 y H24
  se dedujeron de las reglas ARIA, no de escucharlos.
- **Feedback "me gusta / no me gusta"** (opción D de ARCHITECTURE).
