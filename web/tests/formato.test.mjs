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

test("lineaMarca con y sin año", () => {
  assert.equal(lineaMarca({ marca: "Dior", anio: 2015 }), "Dior · 2015");
  assert.equal(lineaMarca({ marca: "Dior", anio: null }), "Dior");
});

test("frasesPorque: conteo compartido y total de la referencia, sin porcentajes", () => {
  const c = { acordes: { compartidos: ["vainilla", "ámbar"], n_compartidos: 2, total_referencia: 8 },
              notas: { compartidos: [], n_compartidos: 0, total_referencia: 0 } };
  assert.deepEqual(frasesPorque(c), ["Acordes en común: vainilla y ámbar (2 de 8)"]);
  assert.deepEqual(frasesPorque(null), []);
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
