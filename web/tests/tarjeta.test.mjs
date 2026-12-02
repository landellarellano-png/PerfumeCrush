// Tarjetas de resultados: el "porqué" partido en chips dice exactamente lo mismo que la frase
// aprobada, y cada familia del modelo tiene emoji y color (frasco) definidos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Motor } from "../src/motor.js";
import { frasesPorque, listaCorta, partirFrase } from "../src/formato.js";
import { ESTILO_FAMILIA, estiloFamilia } from "../src/familias.js";
import { FAMILIAS, frasesPorqueCuestionario } from "../src/preguntas.js";

const leer = (r) => readFileSync(new URL(r, import.meta.url));
const bin = leer("../public/data/modelo.bin");
const motor = new Motor(JSON.parse(leer("../public/data/manifest.json")),
  bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength),
  JSON.parse(leer("../public/data/catalogo.json")));
const golden = JSON.parse(leer("./golden.json"));

/** Vuelve a escribir la frase a partir de sus partes. */
function rearmar({ titulo, items, resto }) {
  const lista = resto ? `${items.join(", ")} ${resto}` : listaCorta(items, Infinity);
  return `${titulo} ${lista}`;
}

test("partirFrase: casos de forma", () => {
  assert.deepEqual(partirFrase("Comparte todas las notas de X: bergamota"),
    { titulo: "Comparte todas las notas de X:", items: ["bergamota"], resto: "" });
  assert.deepEqual(partirFrase("Tiene acordes que buscas: vainilla, ámbar y dulce").items, ["vainilla", "ámbar", "dulce"]);
  assert.deepEqual(partirFrase("Comparte 7 de los 8 acordes de X: a, b, c, d y 3 más"),
    { titulo: "Comparte 7 de los 8 acordes de X:", items: ["a", "b", "c", "d"], resto: "y 3 más" });
  assert.equal(partirFrase("Destacan sus notas de iris y vainilla"), null);
});

test("partirFrase: los chips dicen lo mismo que la frase (parecidos y cuestionario reales)", () => {
  let n = 0;
  for (const c of golden.parecidos.slice(0, 150)) {
    const r = motor.parecidos(c.id);
    for (const x of [...r.resultados, ...r.otras_versiones]) {
      for (const f of frasesPorque(x.coincidencias, r.referencia.nombre)) {
        const p = partirFrase(f);
        assert.ok(p, f);
        assert.ok(p.items.every((i) => i && !i.includes(",") && !/ y /.test(i)), f);
        assert.equal(rearmar(p), f);
        n++;
      }
    }
  }
  for (const c of golden.cuestionario.slice(0, 60)) {
    const res = motor.cuestionario(c.resp);
    for (const x of res.resultados) {
      for (const f of frasesPorqueCuestionario(x.coincidencias, [], motor.notasCaracteristicas(x.id, 6))) {
        const p = partirFrase(f);
        if (p) { assert.equal(rearmar(p), f); n++; }
      }
    }
  }
  assert.ok(n > 1000, `pocas frases revisadas: ${n}`);
});

test("familias: cada familia del modelo tiene emoji y un color --fam-* definido en estilos.css", () => {
  const css = leer("../src/estilos.css").toString();
  assert.deepEqual(Object.keys(ESTILO_FAMILIA), motor.familias);
  for (const F of motor.familias) {
    const { emoji, color } = estiloFamilia(F);
    assert.ok(emoji, F);
    assert.match(css, new RegExp(`--fam-${color}:`), `falta --fam-${color}`);
  }
  assert.match(css, new RegExp(`--fam-${estiloFamilia(null).color}:`));
  assert.deepEqual(FAMILIAS.map((f) => f.emoji), motor.familias.map((F) => ESTILO_FAMILIA[F].emoji));
});
