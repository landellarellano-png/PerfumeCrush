// Textos que muestra la interfaz a partir de los resultados del motor.
// Funciones puras (sin DOM): se prueban con `npm test` (tests/formato.test.mjs).
// Regla de CLAUDE.md: nunca porcentajes de "match" ni cifras de acierto.

const MAX_NOMBRES = 4;

/** "Dior · 2015" (o solo la marca si no hay año). */
export function lineaMarca(r) {
  return r.anio ? `${r.marca} · ${r.anio}` : r.marca;
}

/** Lista corta en español: "a, b y c"; si hay más de `max`, "a, b, c, d y 3 más". */
export function listaCorta(nombres, max = MAX_NOMBRES) {
  if (nombres.length === 0) return "";
  const visibles = nombres.slice(0, max);
  const resto = nombres.length - visibles.length;
  if (resto > 0) return `${visibles.join(", ")} y ${resto} más`;
  if (visibles.length === 1) return visibles[0];
  return `${visibles.slice(0, -1).join(", ")} y ${visibles.at(-1)}`;
}

/**
 * Frases del "porqué" de un resultado a partir de sus coincidencias.
 * Devuelve [] si no comparte nada (la interfaz no muestra la sección).
 * Ej.: ["Acordes en común: vainilla, ámbar y dulce (3 de 8)",
 *       "Notas en común: Tonka Bean y Vanilla (2 de 12)"]
 */
export function frasesPorque(coincidencias) {
  if (!coincidencias) return [];
  const frases = [];
  const { acordes, notas } = coincidencias;
  if (acordes.n_compartidos > 0) {
    frases.push(`Acordes en común: ${listaCorta(acordes.compartidos)} (${acordes.n_compartidos} de ${acordes.total_referencia})`);
  }
  if (notas.n_compartidos > 0) {
    frases.push(`Notas en común: ${listaCorta(notas.compartidos)} (${notas.n_compartidos} de ${notas.total_referencia})`);
  }
  return frases;
}

/** Etiquetas cortas para mostrar como "chips" (sección, familia, temporada, marca conocida). */
export function etiquetas(r) {
  const out = [];
  if (r.seccion) out.push({ texto: r.seccion, tipo: r.seccion === "Populares" ? "popular" : "radar" });
  if (r.familia_dominante) out.push({ texto: r.familia_dominante, tipo: "familia" });
  if (r.etiquetas.temporada) out.push({ texto: r.etiquetas.temporada, tipo: "temporada" });
  if (r.etiquetas.marca_conocida) out.push({ texto: r.etiquetas.marca_conocida, tipo: "aviso" });
  return out;
}

/** Texto del resumen de "otras versiones de esta línea". */
export function tituloOtrasVersiones(n) {
  return n === 1 ? "1 versión más de esta línea" : `${n} versiones más de esta línea`;
}
