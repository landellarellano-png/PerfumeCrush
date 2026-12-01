// Interacción de la página del cuestionario (cuestionario.html).
// Flujo de ARCHITECTURE.md §5: primero el perfume de referencia (ancla), luego las preguntas;
// sin ancla se muestra el aviso de que las sugerencias aciertan menos.
// Todo texto que viene de los datos se inserta con textContent (nunca innerHTML).

import { cargarEnDosFases } from "./motor.js";
import { lineaMarca } from "./formato.js";
import { crearBuscador, el, tarjeta } from "./componentes.js";
import {
  AVISO_SIN_ANCLA, FAMILIAS, GENEROS, INTENSIDADES, MAX_ANCLAS, MAX_FAMILIAS, MOMENTOS,
  NOTAS_PROPIAS_PEDIDAS, SECCIONES, TEMPORADAS, armarRespuestas, frasesPorqueCuestionario, validar,
} from "./preguntas.js";

const $ = (id) => document.getElementById(id);
const form = $("cuestionario");
const entradaAncla = $("busqueda-ancla");
const estado = $("estado-cuestionario");

let catalogo = null;
let motor = null;
let motorListo = null;
let peticion = 0;
const anclas = [];   // fichas elegidas como referencia (máx. MAX_ANCLAS)

// ------------------------------------------------------- formulario
/** Opción (radio o casilla) con su texto y, si hay, una ayuda en gris. */
function opcion(tipo, nombre, { id, texto, ayuda, ejemplos }, marcada = false) {
  const label = el("label", "opcion");
  const input = el("input");
  input.type = tipo;
  input.name = nombre;
  input.value = id;
  input.checked = marcada;
  const cuerpo = el("span", "opcion-texto", texto);
  const extra = ejemplos ?? ayuda;
  if (extra) cuerpo.append(el("span", "opcion-ayuda", extra));
  label.append(input, cuerpo);
  return label;
}

function pintarOpciones() {
  $("opciones-genero").append(...GENEROS.map((o, i) => opcion("radio", "genero", o, i === 0)));
  $("opciones-gustan").append(...FAMILIAS.map((o) => opcion("checkbox", "gustan", o)));
  $("opciones-rechazo").append(...FAMILIAS.map((o) => opcion("checkbox", "rechazo", o)));
  $("opciones-temporadas").append(...TEMPORADAS.map((o) => opcion("checkbox", "temporadas", o)));
  $("opciones-momento").append(...MOMENTOS.map((o, i) => opcion("radio", "momento", o, i === 0)));
  $("opciones-intensidad").append(...INTENSIDADES.map((o, i) => opcion("radio", "intensidad", o, i === 0)));
}

const marcadas = (nombre) => [...form.querySelectorAll(`input[name="${nombre}"]:checked`)].map((i) => i.value);
const elegida = (nombre) => form.querySelector(`input[name="${nombre}"]:checked`)?.value ?? "";

/**
 * Límite de 3 por pregunta y familias excluyentes: una familia marcada como "te gusta" no
 * se puede marcar como "evitar" (y al revés). Se desactiva la casilla y se dice por qué.
 */
function aplicarLimites() {
  const gustan = marcadas("gustan");
  const rechazo = marcadas("rechazo");
  for (const [nombre, propias, otras, aviso] of [
    ["gustan", gustan, rechazo, "limite-gustan"],
    ["rechazo", rechazo, gustan, "limite-rechazo"],
  ]) {
    const lleno = propias.length >= MAX_FAMILIAS;
    for (const input of form.querySelectorAll(`input[name="${nombre}"]`)) {
      input.disabled = !input.checked && (lleno || otras.includes(input.value));
      input.closest(".opcion").classList.toggle("desactivada", input.disabled);
    }
    $(aviso).textContent = lleno ? `Ya elegiste ${MAX_FAMILIAS}; desmarca una para cambiarla.` : "";
  }
  // Con la pregunta plegada, el resumen dice que hay familias marcadas
  $("resumen-rechazo").textContent = rechazo.length
    ? `· ${rechazo.length === 1 ? "1 elegida" : `${rechazo.length} elegidas`}` : "";
}

// ----------------------------------------------------------- anclas
function pintarAnclas() {
  const ul = $("anclas-elegidas");
  ul.replaceChildren(...anclas.map((a, i) => {
    const li = el("li", "ancla");
    const texto = el("span", "ancla-texto");
    texto.append(el("span", "s-nombre", a.nombre), el("span", "s-marca", lineaMarca(a, catalogo.generoSiHomonimo(a.id))));
    const quitar = el("button", "quitar", "Quitar");
    quitar.type = "button";
    quitar.setAttribute("aria-label", `Quitar ${a.nombre} de ${a.marca}`);
    quitar.addEventListener("click", () => {
      anclas.splice(i, 1);
      pintarAnclas();
      $("estado-ancla").textContent = `${a.nombre} quitado.`;
      entradaAncla.focus();
    });
    li.append(texto, quitar);
    return li;
  }));
  const lleno = anclas.length >= MAX_ANCLAS;
  entradaAncla.disabled = !catalogo || lleno;
  entradaAncla.placeholder = lleno ? `Ya añadiste ${MAX_ANCLAS} perfumes`
    : anclas.length ? "Añade otro (opcional)" : "Ej.: Sauvage, La Vie Est Belle, Baccarat…";
}

function anadirAncla(f) {
  entradaAncla.value = "";
  if (anclas.some((a) => a.id === f.id)) {
    $("estado-ancla").textContent = `${f.nombre} ya está en tu lista.`;
    return;
  }
  if (anclas.length >= MAX_ANCLAS) return;
  anclas.push(f);
  pintarAnclas();
  $("estado-ancla").textContent = `${f.nombre} añadido.`;
}

crearBuscador({
  entrada: entradaAncla,
  lista: $("sugerencias-ancla"),
  estado: $("estado-ancla"),
  catalogo: () => catalogo,
  alElegir: anadirAncla,
});

// ------------------------------------------------------------- carga
function mostrarErrorCarga(e) {
  console.error(e);
  const que = e.archivo ? `No se pudo descargar ${e.archivo} (${e.motivo}).` : "No se pudo cargar el catálogo.";
  estado.textContent = `${que} Comprueba tu conexión y pulsa «Reintentar».`;
  if (!catalogo) entradaAncla.placeholder = "Catálogo no disponible";
  $("caja-reintentar").hidden = false;
}

async function iniciar() {
  $("caja-reintentar").hidden = true;
  catalogo = null;
  motor = null;
  estado.textContent = "";
  const fases = cargarEnDosFases("public/data/");
  motorListo = fases.motor.then((m) => {
    motor = m;
    // Las familias de la interfaz deben ser las del modelo (también lo comprueba npm test)
    if (m.familias.join("|") !== FAMILIAS.map((f) => f.id).join("|"))
      console.error("PerfumeCrush: las familias de preguntas.js no coinciden con el modelo");
    return m;
  });
  try {
    catalogo = await fases.catalogo;
  } catch (e) {
    return mostrarErrorCarga(e);
  }
  motorListo.catch(mostrarErrorCarga);
  // Enlace desde "parecidos a uno": ?ancla=123 llega con ese perfume ya añadido
  const id = new URLSearchParams(location.search).get("ancla");
  if (id && !anclas.length) {
    try { anclas.push(catalogo.ficha(catalogo.fila(id))); } catch { /* id desconocido: se ignora */ }
  }
  pintarAnclas();
}

// -------------------------------------------------------- resultados
function leerFormulario() {
  return {
    anclas: [...anclas],
    genero: elegida("genero"),
    gustan: marcadas("gustan"),
    rechazo: marcadas("rechazo"),
    temporadas: marcadas("temporadas"),
    momento: elegida("momento"),
    intensidad: elegida("intensidad"),
  };
}

function mostrarErrores(errores) {
  const caja = $("errores");
  caja.replaceChildren(...errores.map((t) => el("p", null, t)));
  caja.hidden = errores.length === 0;
  if (errores.length) caja.focus();
}

function pintarResultados(res, anclasUsadas) {
  const aviso = $("aviso-sin-ancla");
  aviso.textContent = AVISO_SIN_ANCLA;
  aviso.hidden = !res.sin_ancla;

  const cont = $("secciones");
  cont.replaceChildren();
  for (const s of SECCIONES) {
    const lista = res.secciones[s.id] ?? [];
    const sec = el("section", "seccion");
    const idTitulo = `seccion-${s.id === "Populares" ? "populares" : "radar"}`;
    sec.setAttribute("aria-labelledby", idTitulo);
    const h3 = el("h3", null, s.titulo);
    h3.id = idTitulo;
    sec.append(h3, el("p", "nota", s.nota));
    if (!lista.length) {
      sec.append(el("p", "nota", "No hay sugerencias en esta sección con tus respuestas."));
    } else {
      const ol = el("ol", "lista");
      ol.append(...lista.map((r) => tarjeta(r, {
        catalogo,
        conSeccion: false,  // ya están agrupados por sección
        frases: frasesPorqueCuestionario(r.coincidencias, anclasUsadas, motor.notasCaracteristicas(r.id, NOTAS_PROPIAS_PEDIDAS)),
        accion: { texto: "Ver parecidos a este", aria: `Ver parecidos a este: ${r.nombre} de ${r.marca}`, href: `./?id=${r.id}` },
      })));
      sec.append(ol);
    }
    cont.append(sec);
  }
  $("resultados").hidden = false;
  const titulo = $("titulo-resultados");
  titulo.focus({ preventScroll: true });
  titulo.scrollIntoView({ behavior: "smooth", block: "start" });
}

form.addEventListener("change", aplicarLimites);

form.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const f = leerFormulario();
  const errores = validar(f);
  mostrarErrores(errores);
  if (errores.length) return;

  const mia = ++peticion;
  if (!motor) {
    estado.textContent = "Preparando las sugerencias…";
    try { await motorListo; } catch { return; }  // el error ya se muestra con «Reintentar»
    if (mia !== peticion) return;
  }
  let res;
  try {
    res = motor.cuestionario(armarRespuestas(f));
  } catch (e) {
    console.error(e);
    estado.textContent = "";
    return mostrarErrores(["No pudimos calcular sugerencias con esas respuestas. Revisa la selección e inténtalo de nuevo."]);
  }
  estado.textContent = "";
  pintarResultados(res, f.anclas);
});

$("cambiar-respuestas").addEventListener("click", (ev) => {
  ev.preventDefault();
  form.scrollIntoView({ behavior: "smooth", block: "start" });
  form.querySelector("input:not([disabled])")?.focus({ preventScroll: true });
});

$("reintentar").addEventListener("click", iniciar);

pintarOpciones();
aplicarLimites();
iniciar();
