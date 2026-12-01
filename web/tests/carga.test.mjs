// cargarMotor: cada fallo de descarga o de formato dice qué archivo falló (sin red real).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cargarEnDosFases, cargarMotor, Catalogo, ErrorCarga } from "../src/motor.js";

const leer = (r) => readFileSync(new URL(`../public/data/${r}`, import.meta.url));
const reales = { "manifest.json": leer("manifest.json"), "modelo.bin": leer("modelo.bin"), "catalogo.json": leer("catalogo.json") };

/** Sustituye fetch: `fallos` = {archivo: "red" | 500 | Buffer con contenido alterado}. */
function simular(fallos = {}) {
  globalThis.fetch = async (url) => {
    const archivo = url.split("/").pop();
    const f = fallos[archivo];
    if (f === "red") throw new TypeError("Failed to fetch");
    if (typeof f === "number") return new Response("error", { status: f });
    const cuerpo = f ?? reales[archivo];
    return new Response(cuerpo, { status: 200 });
  };
}

test("carga correcta", async () => {
  simular();
  const m = await cargarMotor("x/");
  assert.equal(m.buscar("sauvage", 1).length, 1);
});

for (const [archivo, fallo, motivo] of [
  ["manifest.json", "red", /sin conexión/],
  ["modelo.bin", 500, /error 500/],
  ["catalogo.json", 404, /error 404/],
  ["catalogo.json", Buffer.from("{roto"), /dañado/],
  ["modelo.bin", reales["modelo.bin"].subarray(0, 100), /incompleto/],
]) {
  test(`fallo en ${archivo} (${motivo})`, async () => {
    simular({ [archivo]: fallo });
    await assert.rejects(cargarMotor("x/"), (e) => e instanceof ErrorCarga && e.archivo === archivo && motivo.test(e.message));
  });
}

test("dos fases: el catálogo llega aunque falle el modelo (buscar funciona sin modelo.bin)", async () => {
  simular({ "modelo.bin": 503 });
  const { catalogo, motor } = cargarEnDosFases("x/");
  const cat = await catalogo;
  assert.ok(cat instanceof Catalogo);
  assert.equal(cat.buscar("sauvage", 1)[0].nombre, "Sauvage");
  await assert.rejects(motor, (e) => e instanceof ErrorCarga && e.archivo === "modelo.bin");
});

test("dos fases: con todo bien, el motor usa el mismo catálogo", async () => {
  simular();
  const { catalogo, motor } = cargarEnDosFases("x/");
  const [c, m] = await Promise.all([catalogo, motor]);
  assert.equal(m.catalogo, c);
  assert.deepEqual(m.buscar("dior sauvage", 3), c.buscar("dior sauvage", 3));
});

test("catalogo.json sin los campos del autocompletar (people, genero) se rechaza", async () => {
  const viejo = JSON.parse(reales["catalogo.json"]);
  delete viejo.people;
  simular({ "catalogo.json": Buffer.from(JSON.stringify(viejo)) });
  await assert.rejects(cargarEnDosFases("x/").catalogo, (e) => e.archivo === "catalogo.json" && /formato/.test(e.message));
});
