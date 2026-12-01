// cargarMotor: cada fallo de descarga o de formato dice qué archivo falló (sin red real).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cargarMotor, ErrorCarga } from "../src/motor.js";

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
