// Tamaño de cada artefacto sin comprimir, gzip -9 y brotli 11. Uso: node bench/medir_tamanos.mjs
import { readFileSync, readdirSync } from "node:fs";
import { gzipSync, brotliCompressSync, constants } from "node:zlib";
const ART = new URL("../../web/public/data/", import.meta.url);
const filas = [];
for (const f of readdirSync(ART)) {
  const b = readFileSync(new URL(f, ART));
  filas.push({ archivo: f, kb: +(b.length / 1024).toFixed(0),
    gzip_kb: +(gzipSync(b, { level: 9 }).length / 1024).toFixed(0),
    brotli_kb: +(brotliCompressSync(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length / 1024).toFixed(0) });
}
console.table(filas);
