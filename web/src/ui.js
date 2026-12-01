// Interacción de la página "parecidos a uno".
// Todo texto que viene de los datos se inserta con textContent (nunca innerHTML).

import { cargarMotor } from "./motor.js";
import { etiquetas, frasesPorque, lineaMarca, tituloOtrasVersiones } from "./formato.js";

const $ = (id) => document.getElementById(id);
const entrada = $("busqueda");
const sugerencias = $("sugerencias");
const estado = $("estado-carga");

const MIN_LETRAS = 2;
const MAX_SUGERENCIAS = 8;
let motor = null;
let opciones = [];       // fichas sugeridas ahora mismo
let activa = -1;         // índice de la sugerencia resaltada con el teclado

/** Crea un elemento con clase y texto (seguro: textContent). */
function el(tag, clase, texto) {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  if (texto != null) e.textContent = texto;
  return e;
}

// ------------------------------------------------------------- carga
async function iniciar() {
  const t0 = performance.now();
  $("caja-reintentar").hidden = true;
  entrada.placeholder = "Cargando catálogo…";
  estado.textContent = "Cargando el catálogo de perfumes…";
  try {
    motor = await cargarMotor("public/data/");
  } catch (e) {
    console.error(e);
    // Decir qué falló y cómo resolverlo (sin conexión, servidor o archivo dañado)
    const que = e.archivo ? `No se pudo descargar ${e.archivo} (${e.motivo}).` : "No se pudo cargar el catálogo.";
    estado.textContent = `${que} Comprueba tu conexión y pulsa «Reintentar».`;
    entrada.placeholder = "Catálogo no disponible";
    $("caja-reintentar").hidden = false;
    return;
  }
  const ms = Math.round(performance.now() - t0);
  console.info(`PerfumeCrush: motor listo en ${ms} ms`, motor.version);
  entrada.disabled = false;
  entrada.placeholder = "Ej.: Sauvage, La Vie Est Belle, Baccarat…";
  estado.textContent = "";

  // Enlace directo: ?id=123 muestra los parecidos de ese perfume
  const id = new URLSearchParams(location.search).get("id");
  if (id) mostrarParecidos(Number(id), { actualizarUrl: false });
  else entrada.focus();
}

// ------------------------------------------------------ autocompletar
function actualizarSugerencias() {
  const texto = entrada.value.trim();
  opciones = texto.length >= MIN_LETRAS ? motor.buscar(texto, MAX_SUGERENCIAS) : [];
  activa = -1;
  sugerencias.replaceChildren();
  if (texto.length < MIN_LETRAS) {
    estado.textContent = "";
    return cerrarSugerencias();
  }
  // Se anuncia en la zona de estado (role=status); la lista solo contiene opciones reales
  if (!opciones.length) {
    estado.textContent = "No encontramos ese perfume en el catálogo.";
    return cerrarSugerencias();
  }
  estado.textContent = opciones.length === 1 ? "1 sugerencia" : `${opciones.length} sugerencias`;
  opciones.forEach((f, i) => {
    const li = el("li");
    li.id = `sug-${i}`;
    li.setAttribute("role", "option");
    li.setAttribute("aria-selected", "false");
    li.append(el("span", "s-nombre", f.nombre), el("span", "s-marca", lineaMarca(f, motor.generoSiHomonimo(f.id))));
    li.addEventListener("mousedown", (ev) => { ev.preventDefault(); elegir(i); });
    sugerencias.append(li);
  });
  sugerencias.hidden = false;
  entrada.setAttribute("aria-expanded", "true");
}

function cerrarSugerencias() {
  sugerencias.hidden = true;
  entrada.setAttribute("aria-expanded", "false");
  entrada.removeAttribute("aria-activedescendant");
}

function resaltar(i) {
  const items = sugerencias.querySelectorAll("[role=option]");
  if (!items.length) return;
  activa = (i + items.length) % items.length;
  items.forEach((li, j) => li.setAttribute("aria-selected", String(j === activa)));
  entrada.setAttribute("aria-activedescendant", items[activa].id);
  items[activa].scrollIntoView({ block: "nearest" });
}

function elegir(i) {
  const f = opciones[i];
  if (!f) return;
  entrada.value = `${f.nombre} — ${f.marca}`;
  cerrarSugerencias();
  mostrarParecidos(f.id);
}

let espera;
entrada.addEventListener("input", () => {
  clearTimeout(espera);
  espera = setTimeout(actualizarSugerencias, 60);
});
entrada.addEventListener("keydown", (ev) => {
  if (sugerencias.hidden && ev.key === "ArrowDown") { actualizarSugerencias(); return; }
  if (ev.key === "ArrowDown") { ev.preventDefault(); resaltar(activa + 1); }
  else if (ev.key === "ArrowUp") { ev.preventDefault(); resaltar(activa - 1); }
  else if (ev.key === "Enter") { ev.preventDefault(); elegir(activa >= 0 ? activa : 0); }
  else if (ev.key === "Escape") cerrarSugerencias();
});
entrada.addEventListener("blur", () => setTimeout(cerrarSugerencias, 100));

// -------------------------------------------------------- resultados
function chips(r) {
  const ul = el("ul", "chips");
  for (const e of etiquetas(r)) ul.append(el("li", `chip chip-${e.tipo}`, e.texto));
  return ul;
}

function tarjeta(r, { conBoton = true, referencia } = {}) {
  const li = el("li", "tarjeta");
  li.append(el("p", "r-nombre", r.nombre), el("p", "r-marca", lineaMarca(r, motor.generoSiHomonimo(r.id))), chips(r));
  const frases = frasesPorque(r.coincidencias, referencia);
  if (frases.length) {
    const ul = el("ul", "porque");
    for (const f of frases) ul.append(el("li", null, f));
    li.append(ul);
  }
  if (conBoton) {
    const b = el("button", "ver-parecidos", "Ver parecidos a este");
    b.type = "button";
    b.setAttribute("aria-label", `Ver parecidos a este: ${r.nombre} de ${r.marca}`);
    b.addEventListener("click", () => {
      entrada.value = `${r.nombre} — ${r.marca}`;
      mostrarParecidos(r.id);
    });
    li.append(b);
  }
  return li;
}

function mostrarParecidos(id, { actualizarUrl = true } = {}) {
  let res;
  try {
    res = motor.parecidos(id);
  } catch {
    estado.textContent = "No encontramos ese perfume.";
    return;
  }
  const { referencia: ref, resultados, otras_versiones: otras } = res;

  const cajaRef = $("referencia");
  cajaRef.replaceChildren(
    el("p", "r-etiqueta", "Parecidos a"),
    el("p", "r-nombre", ref.nombre),
    el("p", "r-marca", lineaMarca(ref, motor.generoSiHomonimo(ref.id))),
    chips(ref),
  );

  $("lista-parecidos").replaceChildren(...resultados.map((r) => tarjeta(r, { referencia: ref.nombre })));

  const det = $("otras-versiones");
  det.hidden = otras.length === 0;
  det.open = false;
  $("titulo-otras").textContent = tituloOtrasVersiones(otras.length);
  $("lista-otras").replaceChildren(...otras.map((r) => tarjeta(r, { referencia: ref.nombre })));

  $("resultados").hidden = false;
  estado.textContent = "";  // borrar avisos anteriores ("No encontramos…")
  document.title = `Parecidos a ${ref.nombre} · PerfumeCrush`;
  if (actualizarUrl) history.pushState({ id }, "", `?id=${id}`);
  // El foco va a la referencia (el botón pulsado ya no existe tras redibujar)
  cajaRef.tabIndex = -1;
  cajaRef.focus({ preventScroll: true });
  cajaRef.scrollIntoView({ behavior: "smooth", block: "start" });
}

window.addEventListener("popstate", () => {
  const id = new URLSearchParams(location.search).get("id");
  if (id) mostrarParecidos(Number(id), { actualizarUrl: false });
  else $("resultados").hidden = true;
});

iniciar();

$("reintentar").addEventListener("click", iniciar);
