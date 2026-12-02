// Textos que muestra la interfaz a partir de los resultados del motor.
// Funciones puras (sin DOM): se prueban con `npm test` (tests/formato.test.mjs).
// Regla de CLAUDE.md: nunca porcentajes de "match" ni cifras de acierto.

import { notaEs } from "./notas_es.js";

const MAX_NOMBRES = 4;

/** "Dior · 2015" (o solo la marca si no hay año); con `genero`, "Natura · 2015 · masculino". */
export function lineaMarca(r, genero = null) {
  return [r.marca, r.anio, genero].filter(Boolean).join(" · ");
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
 * Frases del "porqué" de un resultado a partir de sus coincidencias, diciendo siempre
 * "de qué" son los números (auditoría H18). `referencia` = nombre del perfume consultado.
 * Devuelve [] si no comparte nada (la interfaz no muestra la sección).
 * Ej.: ["Comparte 3 de los 8 acordes principales de Sauvage: vainilla, ámbar y dulce",
 *       "Comparte todas las notas de Sauvage: bergamota y pimienta"]
 * Las notas se muestran en español si están en NOTAS_ES (notas_es.js); si no, en inglés.
 */
export function frasesPorque(coincidencias, referencia = "tu referencia") {
  if (!coincidencias) return [];
  const frases = [];
  const { acordes, notas } = coincidencias;
  if (acordes.n_compartidos > 0) {
    const cuantos = acordes.n_compartidos === acordes.total_referencia
      ? "todos los acordes principales"
      : `${acordes.n_compartidos} de los ${acordes.total_referencia} acordes principales`;
    frases.push(`Comparte ${cuantos} de ${referencia}: ${listaCorta(acordes.compartidos)}`);
  }
  if (notas.n_compartidos > 0) {
    const cuantas = notas.n_compartidos === notas.total_referencia
      ? "todas las notas"
      : `${notas.n_compartidos} de las ${notas.total_referencia} notas`;
    frases.push(`Comparte ${cuantas} de ${referencia}: ${listaCorta(notas.compartidos.map(notaEs))}`);
  }
  return frases;
}

/**
 * Etiquetas cortas para mostrar como "chips". De la sección solo se muestra "Fuera del radar"
 * (decisión D2 de la auditoría: "Populares" dejaba a un tercio de los resultados sin etiqueta).
 */
export function etiquetas(r, { conSeccion = true } = {}) {
  const out = [];
  if (conSeccion && r.seccion === "Fuera del radar") out.push({ texto: r.seccion, tipo: "radar" });
  if (r.familia_dominante) out.push({ texto: r.familia_dominante, tipo: "familia" });
  if (r.etiquetas.temporada) out.push({ texto: r.etiquetas.temporada, tipo: "temporada" });
  if (r.etiquetas.marca_conocida) out.push({ texto: r.etiquetas.marca_conocida, tipo: "aviso" });
  return out;
}

/** Texto del resumen de "otras versiones de esta línea". */
export function tituloOtrasVersiones(n) {
  return n === 1 ? "1 versión más de esta línea" : `${n} versiones más de esta línea`;
}

/**
 * Separa una frase del "porqué" para mostrar sus notas o acordes como chips, sin cambiar
 * el texto: "Comparte 3 de los 8 acordes de X: vainilla, ámbar y dulce" ->
 * { titulo: "Comparte 3 de los 8 acordes de X:", items: ["vainilla", "ámbar", "dulce"], resto: "" }.
 * Con "… y 3 más" al final, resto = "y 3 más". Sin ": " devuelve null (se muestra como texto).
 * Funciona porque ningún nombre de nota o acorde lleva coma ni " y " (lo comprueba npm test).
 */
export function partirFrase(frase) {
  const i = frase.indexOf(": ");
  if (i < 0) return null;
  const titulo = frase.slice(0, i + 1);
  let lista = frase.slice(i + 2);
  let resto = "";
  const mas = lista.match(/^(.*) (y \d+ más)$/);
  if (mas) [, lista, resto] = mas;
  const items = lista.split(", ");
  if (!resto) {
    const ultimo = items.pop();
    const j = ultimo.lastIndexOf(" y ");
    if (j < 0) items.push(ultimo);
    else items.push(ultimo.slice(0, j), ultimo.slice(j + 3));
  }
  return { titulo, items, resto };
}
