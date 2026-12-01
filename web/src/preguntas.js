// Datos y reglas del cuestionario (sin DOM): qué se pregunta, cómo se valida y cómo se
// explica cada resultado. Se prueba con `npm test` (tests/preguntas.test.mjs).
// El diseño de las preguntas está en ml/docs/diseno_cuestionario.md y ARCHITECTURE.md §5.

import { listaCorta } from "./formato.js";
import { notaEs } from "./notas_es.js";

export const MAX_ANCLAS = 3;
export const MAX_FAMILIAS = 3;

/**
 * Las 13 familias en el orden del motor (`motor.familias`; un test lo comprueba) con
 * ejemplos para quien no conoce la jerga. Se declaran aquí para pintar el formulario
 * sin esperar a modelo.bin.
 */
export const FAMILIAS = [
  { id: "cítrica", texto: "Cítrica", ejemplos: "limón, bergamota, toronja" },
  { id: "fresca / acuática", texto: "Fresca / acuática", ejemplos: "marina, ozónica, limpia" },
  { id: "verde / herbal", texto: "Verde / herbal", ejemplos: "hierbas, musgo, pino" },
  { id: "aromática", texto: "Aromática", ejemplos: "lavanda, salvia, romero" },
  { id: "floral", texto: "Floral", ejemplos: "rosa, violeta, iris" },
  { id: "floral blanca", texto: "Floral blanca", ejemplos: "jazmín, tuberosa, azahar" },
  { id: "frutal", texto: "Frutal", ejemplos: "frutos rojos, durazno, coco" },
  { id: "dulce / gourmand", texto: "Dulce / gourmand", ejemplos: "vainilla, caramelo, café" },
  { id: "especiada", texto: "Especiada", ejemplos: "canela, pimienta, cardamomo" },
  { id: "ámbar / oriental", texto: "Ámbar / oriental", ejemplos: "ámbar, resinas, bálsamos" },
  { id: "amaderada", texto: "Amaderada", ejemplos: "sándalo, cedro, pachulí" },
  { id: "cuero / ahumada", texto: "Cuero / ahumada", ejemplos: "cuero, tabaco, humo" },
  { id: "almizclada / polvosa", texto: "Almizclada / polvosa", ejemplos: "almizcle, talco, jabón" },
];

export const GENEROS = [
  { id: "indiferente", texto: "Me da igual" },
  { id: "femenino", texto: "Femeninos" },
  { id: "masculino", texto: "Masculinos" },
];

export const TEMPORADAS = [
  { id: "spring", texto: "Primavera" },
  { id: "summer", texto: "Verano" },
  { id: "autumn", texto: "Otoño" },
  { id: "winter", texto: "Invierno" },
];

export const MOMENTOS = [
  { id: "", texto: "Ambos" },
  { id: "day", texto: "De día" },
  { id: "night", texto: "De noche" },
];

export const INTENSIDADES = [
  { id: "", texto: "Me da igual" },
  { id: "suave", texto: "Suave", ayuda: "cerca de la piel" },
  { id: "moderada", texto: "Moderada" },
  { id: "intensa", texto: "Intensa", ayuda: "se nota a distancia" },
];

/** Aviso obligatorio sin perfume de referencia (ARCHITECTURE.md §5). */
export const AVISO_SIN_ANCLA =
  "Sin un perfume de referencia estas sugerencias son orientativas: encajan con tus gustos " +
  "generales, pero aciertan menos. Si recuerdas uno que te guste, añádelo y mejorarán.";

/**
 * Convierte lo marcado en el formulario en las respuestas de `motor.cuestionario()`.
 * `f` = { anclas: Ficha[], genero, gustan: [], rechazo: [], temporadas: [], momento, intensidad }
 * con "" para "sin preferencia".
 */
export function armarRespuestas(f) {
  return {
    genero: f.genero || "indiferente",
    familias_gustan: [...f.gustan],
    familias_rechazo: [...f.rechazo],
    temporadas: [...f.temporadas],
    momento: f.momento || null,
    intensidad: f.intensidad || null,
    anclas: f.anclas.map((a) => a.id),
  };
}

/** Errores que impiden pedir sugerencias, en lenguaje de persona (lista vacía = válido). */
export function validar(f) {
  const errores = [];
  if (!f.anclas.length && !f.gustan.length)
    errores.push("Elige al menos una familia que te guste o añade un perfume que te encante.");
  if (f.gustan.length > MAX_FAMILIAS || f.rechazo.length > MAX_FAMILIAS)
    errores.push(`Elige como máximo ${MAX_FAMILIAS} familias en cada pregunta.`);
  if (f.gustan.some((x) => f.rechazo.includes(x)))
    errores.push("Una familia no puede estar a la vez entre las que te gustan y las que evitas.");
  if (f.anclas.length > MAX_ANCLAS) errores.push(`Añade como máximo ${MAX_ANCLAS} perfumes.`);
  return errores;
}

/**
 * "Porqué" de un resultado del cuestionario. Sin cifras: la referencia mezcla acordes de
 * familias y de perfumes, y "4 de 15" se leería como una puntuación.
 * Ej.: ["Tiene acordes que buscas: vainilla, ámbar y dulce",
 *       "Comparte notas con Sauvage: bergamota y pimienta"]
 */
export function frasesPorqueCuestionario(coincidencias, anclas = []) {
  if (!coincidencias) return [];
  const frases = [];
  const { acordes, notas } = coincidencias;
  if (acordes.n_compartidos > 0)
    frases.push(`Tiene acordes que buscas: ${listaCorta(acordes.compartidos)}`);
  if (notas.n_compartidos > 0) {
    const con = anclas.length === 1 ? anclas[0].nombre : "tus perfumes";
    frases.push(`Comparte notas con ${con}: ${listaCorta(notas.compartidos.map(notaEs))}`);
  }
  return frases;
}

/** Descripción breve de cada sección de resultados. */
export const SECCIONES = [
  { id: "Populares", titulo: "Populares", nota: "Muy votados en Fragrantica." },
  { id: "Fuera del radar", titulo: "Fuera del radar", nota: "Con menos votos en Fragrantica: menos conocidos, no peores." },
];
