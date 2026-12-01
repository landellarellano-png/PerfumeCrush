// Golden tests: el motor JS debe reproducir EXACTAMENTE la referencia Python
// (ml/src/perfumecrush/web_referencia.py), generada por ml/scripts/build_artifacts.py.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Motor } from "../src/motor.js";

const leer = (ruta) => readFileSync(new URL(ruta, import.meta.url));
const manifest = JSON.parse(leer("../public/data/manifest.json"));
const bin = leer("../public/data/modelo.bin");
const catalogo = JSON.parse(leer("../public/data/catalogo.json"));
const golden = JSON.parse(leer("./golden.json"));
const motor = new Motor(manifest, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength), catalogo);

test("golden y artefactos son de la misma versión", () => {
  assert.deepEqual(golden.version, manifest.version);
});

for (const [tipo, ejecutar] of [
  ["cuestionario", (c) => motor.cuestionario(c.resp)],
  ["parecidos", (c) => motor.parecidos(c.id)],
]) {
  test(`golden ${tipo}: ${golden[tipo].length} casos idénticos a Python`, () => {
    const fallos = [];
    for (const [i, c] of golden[tipo].entries()) {
      try { assert.deepStrictEqual(ejecutar(c), c.esperado); }
      catch (e) { fallos.push(`#${i} (${c.origen}): ${e.message.split("\n")[0]}`); }
    }
    assert.equal(fallos.length, 0, `${fallos.length} casos distintos:\n${fallos.slice(0, 10).join("\n")}`);
  });
}

test("golden incluye bordes y casi-empates", () => {
  for (const tipo of ["cuestionario", "parecidos"]) {
    assert.ok(golden[tipo].some(c => c.origen.startsWith("borde")), `${tipo} sin bordes`);
    assert.ok(golden[tipo].some(c => c.origen.startsWith("casi-empate")), `${tipo} sin casi-empates`);
  }
});
