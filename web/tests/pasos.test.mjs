// Asistente por pasos del cuestionario (sin DOM): qué pasos hay, cuáles se pueden omitir,
// cuándo se puede avanzar y el resumen de respuestas. Regla de CLAUDE.md: basta una familia
// o un perfume de referencia.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  FAMILIAS, GENEROS, INTENSIDADES, MOMENTOS, PASOS, TEMPORADAS,
  armarRespuestas, pasoOpcional, pasoRespondido, puedeAvanzar, resumenPaso, validar,
} from "../src/preguntas.js";

const sinResponder = { anclas: [], genero: null, gustan: [], rechazo: [], temporadas: [], momento: null, intensidad: null };
const ancla = { id: 1, nombre: "Sauvage", marca: "Dior" };

test("pasos: seis, en el orden del diseño, con id único", () => {
  assert.deepEqual(PASOS.map((p) => p.id), ["anclas", "genero", "gustan", "rechazo", "cuando", "intensidad"]);
  assert.equal(new Set(PASOS.map((p) => p.id)).size, PASOS.length);
});

test("pasos: perfumes y familias a evitar se pueden omitir; género, momento e intensidad no", () => {
  for (const id of ["anclas", "rechazo"]) assert.ok(pasoOpcional(id, sinResponder), id);
  for (const id of ["genero", "gustan", "cuando", "intensidad"]) assert.ok(!puedeAvanzar(id, sinResponder), id);
});

test("pasos: las familias que gustan son opcionales solo si hay un perfume de referencia", () => {
  assert.ok(!pasoOpcional("gustan", sinResponder));
  assert.ok(pasoOpcional("gustan", { ...sinResponder, anclas: [ancla] }));
});

test("pasos: 'Me da igual' y 'Ambos' (id '') cuentan como respuesta", () => {
  const f = { ...sinResponder, genero: "indiferente", momento: "", intensidad: "" };
  for (const id of ["genero", "cuando", "intensidad"]) assert.ok(pasoRespondido(id, f), id);
  assert.ok(pasoRespondido("cuando", { ...sinResponder, momento: "night" }));
  assert.ok(!pasoRespondido("cuando", { ...sinResponder, temporadas: ["winter"] }), "la temporada sola no basta");
});

test("pasos: si se puede avanzar por todos los pasos, el formulario es válido y el motor lo acepta", () => {
  const casos = [
    { ...sinResponder, genero: "femenino", gustan: ["floral"], momento: "", intensidad: "" },
    { ...sinResponder, anclas: [ancla], genero: "indiferente", momento: "day", intensidad: "suave" },
  ];
  for (const f of casos) {
    assert.ok(PASOS.every((p) => puedeAvanzar(p.id, f)));
    assert.deepEqual(validar(f), []);
    const r = armarRespuestas(f);
    assert.ok(r.momento === null || typeof r.momento === "string");
    assert.ok(r.intensidad === null || typeof r.intensidad === "string");
  }
});

test("resumen: textos de las opciones, sin cifras de acierto", () => {
  const f = { anclas: [ancla], genero: "masculino", gustan: ["cítrica", "amaderada"], rechazo: [],
    temporadas: ["summer"], momento: "", intensidad: "intensa" };
  assert.equal(resumenPaso("anclas", f), "Sauvage");
  assert.equal(resumenPaso("genero", f), "Masculinos");
  assert.equal(resumenPaso("gustan", f), "Cítrica y amaderada");
  assert.equal(resumenPaso("rechazo", f), "Ninguna");
  assert.equal(resumenPaso("cuando", f), "Verano, de día y de noche");
  assert.equal(resumenPaso("intensidad", f), "Intensa");
  assert.equal(resumenPaso("cuando", { ...f, temporadas: [], momento: "night" }), "De noche");
  for (const p of PASOS) assert.ok(!resumenPaso(p.id, f).includes("%"));
});

test("opciones: todas tienen emoji para las tarjetas grandes", () => {
  for (const o of [...FAMILIAS, ...GENEROS, ...TEMPORADAS, ...MOMENTOS, ...INTENSIDADES])
    assert.ok(o.emoji, `sin emoji: ${o.texto}`);
});
