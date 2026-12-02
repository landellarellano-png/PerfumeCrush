// Servidor de desarrollo LOCAL (no se publica: ver .vercelignore). Sin dependencias.
// Sirve web/ en http://127.0.0.1:8080 comprimiendo con brotli/gzip, como un CDN.
// Uso:  npm start                -> velocidad normal
//       npm run start:lento      -> simula un enlace compartido de 10 Mbps
//       node servidor-local.mjs --mbps 5 --puerto 3000
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { brotliCompressSync, gzipSync, constants } from "node:zlib";

const RAIZ = fileURLToPath(new URL(".", import.meta.url));
const args = process.argv.slice(2);
const opcion = (nombre, def) => {
  const i = args.indexOf(`--${nombre}`);
  return i >= 0 ? Number(args[i + 1]) : def;
};
const PUERTO = opcion("puerto", 8080);
const MBPS = opcion("mbps", 0); // 0 = sin límite

const TIPOS = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".bin": "application/octet-stream",
  ".md": "text/markdown; charset=utf-8", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".ico": "image/x-icon",
};
const COMPRIMIBLE = new Set([".html", ".css", ".js", ".mjs", ".json", ".bin", ".md", ".svg"]);
const cache = new Map(); // ruta -> {br, gzip, plano, mtime}

// Enlace compartido simulado: todas las respuestas se reparten el mismo ancho de banda
let enlaceLibreEn = 0;
function retrasoPorAnchoDeBanda(bytes) {
  if (!MBPS) return 0;
  const ahora = Date.now();
  const inicio = Math.max(ahora, enlaceLibreEn);
  enlaceLibreEn = inicio + (bytes * 8) / (MBPS * 1e6) * 1000;
  return enlaceLibreEn - ahora;
}

async function cuerpo(ruta, codificacion) {
  const { mtimeMs } = await stat(ruta);
  let c = cache.get(ruta);
  if (!c || c.mtime !== mtimeMs) {
    const plano = await readFile(ruta);
    c = { mtime: mtimeMs, plano,
          br: brotliCompressSync(plano, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }),
          gzip: gzipSync(plano, { level: 9 }) };
    cache.set(ruta, c);
  }
  return c[codificacion];
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    let rel = decodeURIComponent(url.pathname);
    if (rel.endsWith("/")) rel += "index.html";
    const ruta = normalize(join(RAIZ, rel));
    if (!ruta.startsWith(RAIZ.endsWith(sep) ? RAIZ : RAIZ + sep)) { res.writeHead(403).end(); return; }
    const ext = extname(ruta);
    const acepta = req.headers["accept-encoding"] ?? "";
    const cod = !COMPRIMIBLE.has(ext) ? "plano" : acepta.includes("br") ? "br" : acepta.includes("gzip") ? "gzip" : "plano";
    const datos = await cuerpo(ruta, cod);
    const cabeceras = { "Content-Type": TIPOS[ext] ?? "application/octet-stream",
                        "Content-Length": datos.length, "Cache-Control": "no-store" };
    if (cod !== "plano") cabeceras["Content-Encoding"] = cod;
    setTimeout(() => { res.writeHead(200, cabeceras); res.end(datos); }, retrasoPorAnchoDeBanda(datos.length));
    console.log(`${req.method} ${url.pathname} ${datos.length} B (${cod})`);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("No encontrado");
  }
}).listen(PUERTO, "127.0.0.1", async () => {
  // Precomprimir los artefactos grandes (brotli 11 tarda segundos; un CDN los sirve ya comprimidos)
  for (const f of ["modelo.bin", "catalogo.json", "manifest.json"]) {
    for (const cod of ["br", "gzip"]) await cuerpo(join(RAIZ, "public", "data", f), cod);
  }
  console.log(`PerfumeCrush en http://127.0.0.1:${PUERTO}/${MBPS ? `  (simulando ${MBPS} Mbps)` : ""}`);
  console.log("Ctrl+C para parar. Solo accesible desde esta máquina.");
});
