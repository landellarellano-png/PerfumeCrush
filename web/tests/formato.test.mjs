// Tests de los textos de la interfaz (sin DOM).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Motor } from "../src/motor.js";
import { etiquetas, frasesPorque, lineaMarca, listaCorta, tituloOtrasVersiones } from "../src/formato.js";

test("listaCorta en español", () => {
  assert.equal(listaCorta([]), "");
  assert.equal(listaCorta(["a"]), "a");
  assert.equal(listaCorta(["a", "b"]), "a y b");
  assert.equal(listaCorta(["a", "b", "c"]), "a, b y c");
  assert.equal(listaCorta(["a", "b", "c", "d", "e", "f"]), "a, b, c, d y 2 más");
});

test("lineaMarca con y sin año, y con género", () => {
  assert.equal(lineaMarca({ marca: "Dior", anio: 2015 }), "Dior · 2015");
  assert.equal(lineaMarca({ marca: "Dior", anio: null }), "Dior");
  assert.equal(lineaMarca({ marca: "Natura", anio: 2015 }, "masculino"), "Natura · 2015 · masculino");
});

test("frasesPorque dice de qué son los números (H18), sin porcentajes", () => {
  const c = { acordes: { compartidos: ["vainilla", "ámbar"], n_compartidos: 2, total_referencia: 8 },
              notas: { compartidos: ["Bergamot"], n_compartidos: 1, total_referencia: 1 } };
  assert.deepEqual(frasesPorque(c, "Sauvage"), [
    "Comparte 2 de los 8 acordes principales de Sauvage: vainilla y ámbar",
    "Comparte todas las notas de Sauvage: bergamota",
  ]);
  assert.deepEqual(frasesPorque(null), []);
});

test("etiquetas: solo 'Fuera del radar' como sección (D2)", () => {
  const base = { familia_dominante: null, etiquetas: { temporada: null, marca_conocida: null } };
  assert.deepEqual(etiquetas({ ...base, seccion: "Populares" }), []);
  assert.deepEqual(etiquetas({ ...base, seccion: null }), []);
  assert.deepEqual(etiquetas({ ...base, seccion: "Fuera del radar" }).map(e => e.texto), ["Fuera del radar"]);
});

test("tituloOtrasVersiones singular y plural", () => {
  assert.equal(tituloOtrasVersiones(1), "1 versión más de esta línea");
  assert.equal(tituloOtrasVersiones(6), "6 versiones más de esta línea");
});

test("ningún texto de la interfaz contiene '%' (CLAUDE.md: sin porcentajes de match)", () => {
  const leer = (r) => readFileSync(new URL(r, import.meta.url));
  const bin = leer("../public/data/modelo.bin");
  const motor = new Motor(JSON.parse(leer("../public/data/manifest.json")),
    bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength),
    JSON.parse(leer("../public/data/catalogo.json")));
  const golden = JSON.parse(leer("./golden.json"));
  for (const c of golden.parecidos.slice(0, 100)) {
    const r = motor.parecidos(c.id);
    for (const x of [...r.resultados, ...r.otras_versiones]) {
      const textos = [...frasesPorque(x.coincidencias), ...etiquetas(x).map(e => e.texto)];
      for (const t of textos) assert.ok(!t.includes("%"), t);
    }
  }
});

test("homónimos: el género distingue a Natura Essencial Exclusivo (12099 / 26140)", () => {
  const leer = (r) => readFileSync(new URL(r, import.meta.url));
  const bin = leer("../public/data/modelo.bin");
  const motor = new Motor(JSON.parse(leer("../public/data/manifest.json")),
    bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength),
    JSON.parse(leer("../public/data/catalogo.json")));
  const g = [motor.generoSiHomonimo(12099), motor.generoSiHomonimo(26140)];
  assert.ok(g.every(Boolean)); assert.notEqual(g[0], g[1]);
  assert.equal(motor.generoSiHomonimo(motor.buscar("dior sauvage", 1)[0].id), null);
});

test("notas en español (revisión 2026-12-01) y respaldo en inglés", () => {
  const c = { acordes: { compartidos: [], n_compartidos: 0, total_referencia: 8 },
              notas: { compartidos: ["Grapefruit", "Labdanum", "Tuberose", "Lily", "Pepperwood™"],
                       n_compartidos: 5, total_referencia: 6 } };
  assert.deepEqual(frasesPorque(c, "X"),
    ["Comparte 5 de las 6 notas de X: toronja, labdanum, tuberosa, azucena y 1 más"]);
  const c2 = { ...c, notas: { compartidos: ["Pepperwood™"], n_compartidos: 1, total_referencia: 6 } };
  assert.deepEqual(frasesPorque(c2, "X"), ["Comparte 1 de las 6 notas de X: Pepperwood™"]);
});
