// Identidad visual de cada familia olfativa: emoji y color (variable CSS --fam-*).
// Lo usan las tarjetas del cuestionario (preguntas.js) y el frasco de los resultados
// (componentes.js). Las claves son las familias del modelo; npm test comprueba que estén todas.

export const ESTILO_FAMILIA = {
  "cítrica": { emoji: "🍋", color: "citrica" },
  "fresca / acuática": { emoji: "🌊", color: "acuatica" },
  "verde / herbal": { emoji: "🌿", color: "verde" },
  "aromática": { emoji: "🪻", color: "aromatica" },
  "floral": { emoji: "🌹", color: "floral" },
  "floral blanca": { emoji: "🌼", color: "floral-blanca" },
  "frutal": { emoji: "🍑", color: "frutal" },
  "dulce / gourmand": { emoji: "🍮", color: "gourmand" },
  "especiada": { emoji: "🌶️", color: "especiada" },
  "ámbar / oriental": { emoji: "🕯️", color: "ambar" },
  "amaderada": { emoji: "🪵", color: "amaderada" },
  "cuero / ahumada": { emoji: "🔥", color: "cuero" },
  "almizclada / polvosa": { emoji: "🫧", color: "almizclada" },
};

/** Perfumes sin familia dominante: frasco neutro. */
const SIN_FAMILIA = { emoji: "✨", color: "sin" };

export const estiloFamilia = (familia) => ESTILO_FAMILIA[familia] ?? SIN_FAMILIA;
