# PerfumeCrush: rediseño de interfaz

## Qué es
Herramienta web de recomendación de perfumes y pieza de portafolio. No vende nada ni recoge contactos.
- Para el público: encontrar perfumes parecidos a uno que le encanta (por notas y acordes) o recibir sugerencias respondiendo un cuestionario.
- Para el portafolio: mostrar un proyecto de datos con método claro, cifras honestas y límites explicados.

Público principal: personas a las que les gustan los perfumes, sin conocimientos técnicos, sobre todo desde el celular (diseña mobile first).
Público secundario: reclutadores y gente técnica que lee "Detalle técnico".

## Estado
La app funciona y está verificada. El contenido y el tono están aprobados. El trabajo es SOLO de diseño y experiencia de uso.

## Stack (fijo)
- HTML, CSS y JavaScript sin framework ni paso de build. No añadir React, Tailwind ni bundlers.
- Un solo archivo de estilos: `web/src/estilos.css`, con variables CSS y modo claro/oscuro.
- Tests: `npm test`. Despliegue: Vercel, sitio estático.
- Idioma: español de México.

## Lo que NO se toca
- El motor de recomendaciones (corre en el navegador y está probado tal cual).
- Los textos con cifras de "Cómo funciona" (protegidos por tests).
- Las reglas de validación del cuestionario (basta una familia o un perfume de referencia).
- Ejecutar `npm test` antes y después de cada cambio. Si un test falla, se corrige el diseño, no el test.

## Reglas obligatorias
- Nunca mostrar porcentaje de "match" ni cifras de acierto en los resultados.
- Atribución visible en el pie de todas las páginas: datos de Fragrantica vía Kaggle (licencia CC BY-NC-SA 4.0), con los enlaces actuales.
- Sin imágenes de Fragrantica ni fotos de frascos de marcas. Tampoco logos de marcas ni imágenes sacadas de otros sitios.
- Áreas táctiles de al menos 44 px.
- Accesible con teclado y lector de pantalla: foco visible, etiquetas, `aria-live` para cambios de paso, contraste suficiente.
- Respetar `prefers-reduced-motion`.
- Modo claro y oscuro, siguiendo la preferencia del sistema y con selector manual.
- Rendimiento: el buscador debe quedar usable en menos de ~0.5 s a 10 Mbps. Sin fuentes pesadas (máximo 2 familias, `font-display: swap`) y sin librerías de íconos.

## Dirección de diseño
- Limpio, cálido y amigable, con mucho aire. Tipografía grande y legible, jerarquía clara.
- Emojis como recurso visual principal, como en la versión actual (familias olfativas, género, temporada, momento, intensidad).
- Sin fotos de perfumes. Alternativa propia para las tarjetas: un "frasco" dibujado en SVG o CSS, original y genérico, teñido con un color derivado de la familia olfativa dominante, más el emoji de esa familia. No imita ningún frasco real.
- Nombre del sitio: PerfumeCrush. Se puede proponer un logotipo tipográfico simple (sin imágenes).
- Etiquetas de notas y acordes como chips legibles.
- Esta pensado para ser subido a VERCEL

## Estructura (páginas ya existentes)
1. **Inicio, "Parecidos a uno"**: buscador con autocompletado y enlace al cuestionario. Al elegir un perfume, se muestra la referencia y sus 10 parecidos en tarjetas (con su "porqué" y etiquetas) y un desplegable "otras versiones de esta línea".
2. **Cuestionario**: flujo por pasos, ver abajo. Resultados en dos secciones: "Populares" y "Fuera del radar".
3. **Cómo funciona**: pestañas "En pocas palabras" (público general) y "Detalle técnico" (tablas y fórmula).

## Cuestionario por pasos (requisito principal del rediseño)
Hoy todo se muestra en una sola pantalla; debe ser un asistente de una pregunta por pantalla.
- Barra de progreso con porcentaje y contador "Pregunta X / N" (N sale de la cantidad real de pasos, no se escribe a mano).
- Tarjetas grandes seleccionables con emoji y etiqueta; en celular, a una columna.
- Botones "Atrás" y "Siguiente pregunta" (deshabilitado hasta que haya respuesta, salvo en pasos opcionales).
- Pasos sugeridos: 1) perfumes que te gustan (opcional, hasta 3), 2) género (los unisex siempre se incluyen), 3) familias que te gustan (hasta 3), 4) familias que quieres evitar (opcional), 5) temporada y momento, 6) intensidad.
- Los pasos opcionales tienen botón "Omitir".
- Conservar las respuestas al ir atrás. Tras la última pregunta, pantalla breve de "Buscando..." y luego los resultados.
- Al terminar se puede editar y repetir el cuestionario sin perder lo respondido.

## Convenciones
- Variables CSS para colores, espaciado, radios y tipografía. Nada de valores sueltos repetidos.
- Nombres de clases en español y descriptivos.
- JavaScript sin dependencias, módulos pequeños. No reescribir lo que ya funciona.
- Cambios pequeños y verificables. Revisar en el navegador a 375 px y a 1280 px, en claro y en oscuro.

## Qué evitar
- Estética genérica de plantilla, degradados morados, sombras excesivas.
- Animaciones largas o que bloqueen la interacción.
- Textos nuevos con tono vendedor o promesas de acierto.
