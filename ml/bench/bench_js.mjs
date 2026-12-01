// Mide el motor JS (opción A): carga, consulta en caliente y concordancia con golden.
// Uso: node bench/bench_js.mjs
import { readFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { Motor } from "./runtime.mjs";

const ART = new URL("../../web/public/data/", import.meta.url);
const GOLDEN = new URL("../../web/tests/golden.json", import.meta.url);
const t0 = performance.now();
const manifest = JSON.parse(readFileSync(new URL("manifest.json", ART), "utf8"));
const bin = readFileSync(new URL("modelo.bin", ART));
const buffer = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength);
const motor = new Motor(manifest, buffer);
const catalogo = JSON.parse(readFileSync(new URL("catalogo.json", ART), "utf8"));
const tCarga = performance.now() - t0;

const casos = JSON.parse(readFileSync(GOLDEN, "utf8")).casos;
const cuest = casos.filter(c => c.tipo === "cuestionario"), parec = casos.filter(c => c.tipo === "parecidos");

const t1 = performance.now(); motor.recomendar(cuest[0].resp); const tPrimera = performance.now() - t1;

const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function medir(fn, lista, esperado) {
  const t = []; let iguales = 0;
  for (const c of lista) { const s = performance.now(); const r = fn(c); t.push(performance.now() - s); iguales += igual(r, esperado(c)); }
  t.sort((x, y) => x - y);
  return { mediana_ms: +t[Math.floor(t.length / 2)].toFixed(2), p95_ms: +t[Math.floor(t.length * 0.95)].toFixed(2), iguales: `${iguales}/${lista.length}` };
}

// Autocompletar: búsqueda lineal por subcadena sobre "marca nombre"
const textos = catalogo.nombre.map((n, i) => `${catalogo.marca[i]} ${n}`.toLowerCase());
const consultas = ["sauv", "dior hom", "baccarat", "lattafa", "vanil", "tom ford oud", "zara", "aqua di", "la vie", "y"];
const ta = performance.now(); let hits = 0;
for (let r = 0; r < 100; r++) for (const q of consultas) { let n = 0; for (let i = 0; i < textos.length && n < 10; i++) if (textos[i].includes(q)) n++; hits += n; }
const tAuto = (performance.now() - ta) / (100 * consultas.length);

console.log(JSON.stringify({
  motor: "js (node " + process.version + ")", carga_artefactos_ms: +tCarga.toFixed(1), primera_consulta_ms: +tPrimera.toFixed(1),
  cuestionario_top10: medir(c => motor.recomendar(c.resp), cuest, c => c.top10),
  cuestionario_secciones: medir(c => motor.secciones(c.resp), cuest, c => c.secciones),
  parecidos: medir(c => motor.parecidos(c.fila), parec, c => c.top10),
  autocompletar_ms: +tAuto.toFixed(3),
}));
