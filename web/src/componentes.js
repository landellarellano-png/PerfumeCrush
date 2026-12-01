// Piezas de interfaz compartidas por "parecidos a uno" (ui.js) y el cuestionario
// (cuestionario.js): el buscador con autocompletar y las tarjetas de resultados.
// Todo texto que viene de los datos se inserta con textContent (nunca innerHTML).

import { etiquetas, lineaMarca } from "./formato.js";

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

/** Chips de un resultado (sección, familia, temporada, aviso de marca). */
export function chips(r, opciones) {
  const ul = el("ul", "chips");
  for (const e of etiquetas(r, opciones)) ul.append(el("li", `chip chip-${e.tipo}`, e.texto));
  return ul;
}

/**
 * Tarjeta de un perfume. `frases` = líneas del "porqué".
 * `accion`: { texto, aria, href } (enlace) o { texto, aria, alPulsar } (botón), o null.
 */
export function tarjeta(r, { catalogo, frases = [], accion = null, conSeccion = true } = {}) {
  const li = el("li", "tarjeta");
  li.append(el("p", "r-nombre", r.nombre), el("p", "r-marca", lineaMarca(r, catalogo.generoSiHomonimo(r.id))),
            chips(r, { conSeccion }));
  if (frases.length) {
    const ul = el("ul", "porque");
    for (const f of frases) ul.append(el("li", null, f));
    li.append(ul);
  }
  if (accion) {
    const b = accion.href ? el("a", "ver-parecidos", accion.texto) : el("button", "ver-parecidos", accion.texto);
    if (accion.href) b.href = accion.href;
    else { b.type = "button"; b.addEventListener("click", accion.alPulsar); }
    b.setAttribute("aria-label", accion.aria);
    li.append(b);
  }
  return li;
}
