## FASE ACTUAL: Fases 2, 3 y 4 de ARCHITECTURE.md completadas en local (sin desplegar)
Fase 1: motor JS + 666 golden. Fase 2 ("parecidos a uno") y Fase 3 (cuestionario,
`web/cuestionario.html`): verificadas en navegador. Fase 4 ("Cómo funciona",
`web/como-funciona.html`): sus cifras se comprueban contra EXPERIMENTS.md en `npm test`; si
cambia una cifra, cambiar las dos. Ver ARCHITECTURE §11. Falta: despliegue en Vercel
(Root Directory = `web`), prueba en un móvil real y luego Fase 5 (evaluación humana, Exp 8).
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