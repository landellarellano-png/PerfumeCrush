// Piezas de interfaz compartidas por "parecidos a uno" (ui.js) y el cuestionario
// (cuestionario.js): el buscador con autocompletar, el frasco y las tarjetas de resultados.
// Todo texto que viene de los datos se inserta con textContent (nunca innerHTML).

import { etiquetas, lineaMarca, partirFrase } from "./formato.js";
import { estiloFamilia } from "./familias.js";

const MIN_LETRAS = 2;
const MAX_SUGERENCIAS = 8;

/** Crea un elemento con clase y texto (seguro: textContent). */
export function el(tag, clase, texto) {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  if (texto != null) e.textContent = texto;
  return e;
}

/**
 * Combobox ARIA de perfumes sobre un <input role=combobox> y un <ul role=listbox>.
 * Las sugerencias y el "sin resultados" se anuncian en `estado` (role=status).
 * `catalogo()` devuelve el Catalogo cargado (o null mientras carga);
 * `alElegir(ficha)` recibe el perfume elegido.
 */
export function crearBuscador({ entrada, lista, estado, catalogo, alElegir }) {
  let opciones = [];
  let activa = -1;
  const prefijo = `${lista.id}-op`;

  function cerrar() {
    lista.hidden = true;
    entrada.setAttribute("aria-expanded", "false");
    entrada.removeAttribute("aria-activedescendant");
  }

  function actualizar() {
    const cat = catalogo();
    const texto = entrada.value.trim();
    opciones = cat && texto.length >= MIN_LETRAS ? cat.buscar(texto, MAX_SUGERENCIAS) : [];
    activa = -1;
    lista.replaceChildren();
    if (texto.length < MIN_LETRAS) {
      estado.textContent = "";
      return cerrar();
    }
    // Se anuncia en la zona de estado; la lista solo contiene opciones reales
    if (!opciones.length) {
      estado.textContent = "No encontramos ese perfume en el catálogo.";
      return cerrar();
    }
    estado.textContent = opciones.length === 1 ? "1 sugerencia" : `${opciones.length} sugerencias`;
    opciones.forEach((f, i) => {
      const li = el("li");
      li.id = `${prefijo}-${i}`;
      li.setAttribute("role", "option");
      li.setAttribute("aria-selected", "false");
      li.append(el("span", "s-nombre", f.nombre), el("span", "s-marca", lineaMarca(f, cat.generoSiHomonimo(f.id))));
      li.addEventListener("mousedown", (ev) => { ev.preventDefault(); elegir(i); });
      lista.append(li);
    });
    lista.hidden = false;
    entrada.setAttribute("aria-expanded", "true");
  }

  function resaltar(i) {
    const items = lista.querySelectorAll("[role=option]");
    if (!items.length) return;
    activa = (i + items.length) % items.length;
    items.forEach((li, j) => li.setAttribute("aria-selected", String(j === activa)));
    entrada.setAttribute("aria-activedescendant", items[activa].id);
    items[activa].scrollIntoView({ block: "nearest" });
  }

  function elegir(i) {
    const f = opciones[i];
    if (!f) return;
    cerrar();
    estado.textContent = "";
    alElegir(f);
  }

  let espera;
  entrada.addEventListener("input", () => {
    clearTimeout(espera);
    espera = setTimeout(actualizar, 60);
  });
  entrada.addEventListener("keydown", (ev) => {
    if (lista.hidden && ev.key === "ArrowDown") { actualizar(); return; }
    if (ev.key === "ArrowDown") { ev.preventDefault(); resaltar(activa + 1); }
    else if (ev.key === "ArrowUp") { ev.preventDefault(); resaltar(activa - 1); }
    else if (ev.key === "Enter") {
      ev.preventDefault();  // también evita enviar el formulario del cuestionario
      if (!lista.hidden) elegir(activa >= 0 ? activa : 0);
    }
    else if (ev.key === "Escape") cerrar();
  });
  entrada.addEventListener("blur", () => setTimeout(cerrar, 100));

  return { cerrar };
}

// ------------------------------------------------------------ frasco
const SVG = "http://www.w3.org/2000/svg";

function forma(tag, clase, atributos) {
  const e = document.createElementNS(SVG, tag);
  e.setAttribute("class", clase);
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, v);
  return e;
}

/**
 * Frasco genérico dibujado (no imita ningún frasco real), con el líquido del color de la
 * familia dominante (--color-familia) y su emoji. Decorativo: el nombre de la familia
 * ya está en los chips, así que se oculta al lector de pantalla.
 */
export function frasco(familia, clase = "") {
  const { emoji, color } = estiloFamilia(familia);
  const caja = el("div", `frasco ${clase}`.trim());
  caja.setAttribute("aria-hidden", "true");
  caja.style.setProperty("--color-familia", `var(--fam-${color})`);
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 64 84");
  svg.setAttribute("focusable", "false");
  svg.append(
    forma("rect", "frasco-tapa", { x: 21, y: 2, width: 22, height: 12, rx: 3 }),
    forma("rect", "frasco-tapa", { x: 27, y: 14, width: 10, height: 6 }),
    forma("rect", "frasco-cuerpo", { x: 7, y: 20, width: 50, height: 61, rx: 17 }),
    forma("rect", "frasco-liquido", { x: 12, y: 40, width: 40, height: 36, rx: 12 }),
    forma("rect", "frasco-brillo", { x: 15, y: 27, width: 4, height: 22, rx: 2 }),
  );
  caja.append(svg, el("span", "frasco-emoji", emoji));
  return caja;
}

// ------------------------------------------------------------- tarjetas
/** Chips de un resultado (sección, familia con su emoji, temporada, aviso de marca). */
export function chips(r, opciones) {
  const ul = el("ul", "chips");
  for (const e of etiquetas(r, opciones)) {
    const li = el("li", `chip chip-${e.tipo}`);
    if (e.tipo === "familia") {
      li.style.setProperty("--color-familia", `var(--fam-${estiloFamilia(r.familia_dominante).color})`);
      const icono = el("span", "chip-emoji", estiloFamilia(r.familia_dominante).emoji);
      icono.setAttribute("aria-hidden", "true");
      li.append(icono);
    }
    li.append(e.texto);
    ul.append(li);
  }
  return ul;
}

/**
 * Una línea del "porqué": el encabezado como texto y las notas o acordes como chips.
 * El texto leído es el mismo que la frase original (partirFrase lo garantiza, con tests).
 */
function lineaPorque(frase) {
  const li = el("li");
  const p = partirFrase(frase);
  if (!p) { li.textContent = frase; return li; }
  const lista = el("ul", "chips chips-notas");
  lista.append(...p.items.map((t) => el("li", "chip-nota", t)));
  if (p.resto) lista.append(el("li", "porque-resto", p.resto));
  li.append(el("span", "porque-titulo", p.titulo), lista);
  return li;
}

/**
 * Tarjeta de un perfume: frasco teñido por su familia y, al lado, nombre, marca, chips y
 * el "porqué". `accion`: { texto, aria, href } (enlace) o { texto, aria, alPulsar } (botón).
 */
export function tarjeta(r, { catalogo, frases = [], accion = null, conSeccion = true } = {}) {
  const li = el("li", "tarjeta");
  const cuerpo = el("div", "tarjeta-cuerpo");
  cuerpo.append(el("p", "r-nombre", r.nombre), el("p", "r-marca", lineaMarca(r, catalogo.generoSiHomonimo(r.id))),
                chips(r, { conSeccion }));
  if (frases.length) {
    const ul = el("ul", "porque");
    ul.append(...frases.map(lineaPorque));
    cuerpo.append(ul);
  }
  if (accion) {
    const b = accion.href ? el("a", "ver-parecidos", accion.texto) : el("button", "ver-parecidos", accion.texto);
    if (accion.href) b.href = accion.href;
    else { b.type = "button"; b.addEventListener("click", accion.alPulsar); }
    b.setAttribute("aria-label", accion.aria);
    cuerpo.append(b);
  }
  li.append(frasco(r.familia_dominante, "tarjeta-frasco"), cuerpo);
  return li;
}
