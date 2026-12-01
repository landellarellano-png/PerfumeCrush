# bench/ — prototipos históricos de ARCHITECTURE.md

Motores mínimos (`runtime_py.py`, `runtime.mjs`) y mediciones usados para elegir la arquitectura
(commit `64124dc`). Leen el formato de golden de ese momento y **no** se mantienen.

El motor vigente es `web/src/motor.js` (API en `web/src/API.md`), verificado con `npm test`
contra la referencia `ml/src/perfumecrush/web_referencia.py`.
