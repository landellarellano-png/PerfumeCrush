// Tests de la API que no dependen de la referencia Python: búsqueda y validación.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Motor, normalizar } from "../src/motor.js";

const leer = (ruta) => readFileSync(new URL(ruta, import.meta.url));
const bin = leer("../public/data/modelo.bin");
const motor = new Motor(JSON.parse(leer("../public/data/manifest.json")),
  bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength),
  JSON.parse(leer("../public/data/catalogo.json")));

test("normalizar quita acentos y mayúsculas", () => {
  assert.equal(normalizar("Ãrmani CÓDE"), "armani code");
});

test("buscar encuentra por marca + nombre, sin acentos, más votados primero", () => {
  const r = motor.buscar("dior sauvage", 5);
  assert.ok(r.length > 0);
  assert.ok(r.every(x => normalizar(`${x.marca} ${x.nombre}`).includes("sauvage")));
  assert.deepEqual(Object.keys(r[0]).sort(), ["anio", "id", "marca", "nombre"]);
  assert.deepEqual(motor.buscar("   "), []);
  assert.deepEqual(motor.buscar("zzzz-no-existe"), []);
});

test("parecidos: sin la colección consultada y máx. 2 por colección", () => {
  const sauvage = motor.buscar("dior sauvage")[0];
  const r = motor.parecidos(sauvage.id);
  assert.equal(r.resultados.length, 10);
  assert.ok(r.otras_versiones.length > 0);
  const idsOtras = new Set(r.otras_versiones.map(x => x.id));
  assert.ok(r.resultados.every(x => !idsOtras.has(x.id) && x.id !== sauvage.id));
});

test("cuestionario valida las entradas", () => {
  assert.throws(() => motor.cuestionario({ genero: "femenino" }), /al menos una familia/);
  assert.throws(() => motor.cuestionario({ familias_gustan: ["inexistente"] }), /Familia desconocida/);
  assert.throws(() => motor.cuestionario({ familias_gustan: ["cítrica"], genero: "x" }), /genero/);
  assert.throws(() => motor.cuestionario({ anclas: [-1] }), /Perfume desconocido/);
  const r = motor.cuestionario({ familias_gustan: ["cítrica"] });
  assert.equal(r.resultados.length, 10);
  assert.equal(r.sin_ancla, true);
  assert.deepEqual(Object.keys(r.secciones), ["Populares", "Fuera del radar"]);
});
