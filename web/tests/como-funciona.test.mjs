// "Cómo funciona": las cifras de la página deben salir de EXPERIMENTS.md (criterio de la Fase 4)
// y el ejemplo debe ser lo que de verdad devuelve el motor.
// Cada cifra se marca en el HTML con data-exp="7b" data-valor="0.4792": el valor tiene que
// aparecer (redondeado a sus decimales) en la sección "## Exp 7b — …" de EXPERIMENTS.md.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Motor } from "../src/motor.js";
import { notaEs } from "../src/notas_es.js";

const leer = (r) => readFileSync(new URL(r, import.meta.url));
const html = leer("../como-funciona.html").toString();
const experimentos = leer("../../EXPERIMENTS.md").toString();

/** Texto de la sección "## Exp {id} — …" hasta la siguiente sección de nivel 2. */
function seccion(id) {
  const ini = experimentos.search(new RegExp(`^## Exp ${id} —`, "m"));
  assert.ok(ini >= 0, `No existe la sección Exp ${id} en EXPERIMENTS.md`);
  const resto = experimentos.slice(ini + 3);
  const fin = resto.search(/^## /m);
  return fin < 0 ? resto : resto.slice(0, fin);
}

const decimales = (t) => (t.split(".")[1] ?? "").length;

/** Cifras marcadas: [{ exp, valor, texto }] (texto = contenido visible si es un número). */
function cifrasMarcadas() {
  const re = /<(\w+)[^>]*\bdata-exp="([^"]+)"[^>]*\bdata-valor="([^"]+)"[^>]*>([^<]*)</g;
  return [...html.matchAll(re)].map(([, , exp, valor, texto]) => ({ exp, valor, texto: texto.trim() }));
}

test("cómo funciona: cada cifra marcada está en su experimento de EXPERIMENTS.md", () => {
  const cifras = cifrasMarcadas();
  assert.ok(cifras.length >= 30, `pocas cifras marcadas: ${cifras.length}`);
  // Sin marcar no se cuela ninguna: todo data-exp lleva data-valor
  assert.equal((html.match(/data-exp=/g) ?? []).length, cifras.length);
  for (const { exp, valor } of cifras) {
    const d = decimales(valor);
    const objetivo = Number(valor).toFixed(d);
    const numeros = (seccion(exp).match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => Number(n.replace(",", "")));
    assert.ok(numeros.some((n) => n.toFixed(d) === objetivo),
      `Exp ${exp}: ${valor} no aparece en EXPERIMENTS.md`);
  }
});

test("cómo funciona: el número visible corresponde a su valor (tal cual, o de cada 100)", () => {
  for (const { exp, valor, texto } of cifrasMarcadas()) {
    if (!/^\d+(\.\d+)?$/.test(texto)) continue;  // "Casi la mitad", "1 de cada 5": se revisan a mano
    const d = decimales(texto);
    const v = Number(valor);
    assert.ok([v, v * 100].some((x) => x.toFixed(d) === Number(texto).toFixed(d)),
      `Exp ${exp}: se muestra ${texto} para ${valor}`);
  }
});

test("cómo funciona: el ejemplo (La Vie Est Belle → Queen of Life) es lo que da el motor", () => {
  const bin = leer("../public/data/modelo.bin");
  const motor = new Motor(JSON.parse(leer("../public/data/manifest.json")),
    bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength),
    JSON.parse(leer("../public/data/catalogo.json")));
  const ref = motor.buscar("lancome la vie est belle", 1)[0];
  assert.equal(ref.nombre, "La Vie Est Belle");
  const top3 = motor.parecidos(ref.id).resultados.slice(0, 3);
  const r = top3.find((x) => x.nombre === "Queen of Life" && x.marca === "La Rive");
  assert.ok(r, "Queen of Life ya no está entre los 3 primeros parecidos");
  const { acordes, notas } = r.coincidencias;
  assert.deepEqual([acordes.n_compartidos, acordes.total_referencia], [7, 8]);
  assert.equal(notas.n_compartidos, notas.total_referencia);  // "Todas"
  assert.ok(html.includes(`${acordes.compartidos.slice(0, 5).join(", ")}…`));
  assert.ok(html.includes(`${notas.compartidos.slice(0, 5).map(notaEs).join(", ")}…`));
});

test("cómo funciona: atribución completa y sin porcentajes en la parte para público general", () => {
  const texto = html.replace(/\s+/g, " ");
  for (const t of ["Kaggle, ledecanteur", "Fragrantica", "CC BY-NC-SA 4.0", "sin afiliación con Fragrantica"])
    assert.ok(texto.includes(t), t);
  const general = html.slice(html.indexOf('id="general"'), html.indexOf('id="tecnico"'));
  assert.ok(!general.includes("%"), "la parte general usa “de cada 100”, no porcentajes");
});
