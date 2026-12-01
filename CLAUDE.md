## FASE ACTUAL: Fase 2 de ARCHITECTURE.md (página "parecidos a uno")
Fase 1 completada (motor JS + 666 golden). Fase 2 completada en local, auditada y verificada en navegador
(`reports/auditoria/RESUMEN.md`, G1–G6 aplicados; ARCHITECTURE §11). Falta:
despliegue en Vercel (Root Directory = `web`) y prueba en un móvil real.
Modelos y pesos CERRADOS. Prueba (Exp 3) y validación (Exp 5b) CONSUMIDAS.

## Decisiones de arquitectura (confirmadas)
- Opción A (estática, motor JS en el navegador) + D (backend solo para feedback en v2).
- HTML/CSS/JS sin build. Tests con Node (`npm test`).
- Se versionan en git SOLO los artefactos derivados en `web/public/data/` y los golden tests
  `web/tests/golden.json` (excepciones a la regla de datos crudos). Nunca datos crudos,
  imágenes ni descripciones de Fragrantica.
- "Parecidos a uno": máx. 2 por colección, se excluye la colección del perfume consultado y
  se ofrece enlace aparte a "otras versiones de esta línea".
- Textos: ningún porcentaje de "match" ni cifras de acierto en los resultados; la página
  "Cómo funciona" lleva el método, las métricas y las limitaciones. Atribución en el pie.
- Interfaz en español: se traducen los acordes; las notas pueden quedar en inglés.