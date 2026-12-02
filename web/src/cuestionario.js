// Interacción de la página del cuestionario (cuestionario.html): asistente de una pregunta
// por pantalla. Los pasos, cuáles se pueden omitir y el resumen salen de preguntas.js (PASOS,
// probado con npm test); aquí solo se muestran y se navega entre ellos.
// Flujo de ARCHITECTURE.md §5: primero el perfume de referencia (ancla), luego las preguntas;
// sin ancla se muestra el aviso de que las sugerencias aciertan menos.
// Todo texto que viene de los datos se inserta con textContent (nunca innerHTML).

import { cargarEnDosFases } from "./motor.js";
import { lineaMarca } from "./formato.js";
import { crearBuscador, el, tarjeta } from "./componentes.js";
import {
  AVISO_SIN_ANCLA, FAMILIAS, GENEROS, INTENSIDADES, MAX_ANCLAS, MAX_FAMILIAS, MOMENTOS,
  NOTAS_PROPIAS_PEDIDAS, PASOS, SECCIONES, TEMPORADAS, armarRespuestas, frasesPorqueCuestionario,
  pasoOpcional, pasoRespondido, puedeAvanzar, resumenPaso, validar,
} from "./preguntas.js";

const $ = (id) => document.getElementById(id);
const form = $("cuestionario");
const entradaAncla = $("busqueda-ancla");
const estado = $("estado-cuestionario");
const pantallas = { asistente: $("asistente"), buscando: $("buscando"), resultados: $("resultados") };
const secciones = [...form.querySelectorAll(".paso")];
const N = PASOS.length;
const sinMovimiento = matchMedia("(prefers-reduced-motion: reduce)");
/** Tiempo mínimo de "Buscando…": lo justo para que se lea, sin bloquear. */
const PAUSA_BUSCANDO_MS = 600;

let catalogo = null;
let motor = null;
let motorListo = null;
let peticion = 0;
let pasoActual = 0;
let yaTermino = false;   // tras ver resultados, se puede saltar a ellos desde cualquier paso
const anclas = [];       // fichas elegidas como referencia (máx. MAX_ANCLAS)

if (secciones.map((s) => s.dataset.paso).join() !== PASOS.map((p) => p.id).join())
  console.error("PerfumeCrush: los pasos de cuestionario.html no coinciden con PASOS");

// ------------------------------------------------------- opciones
/** Tarjeta seleccionable: radio o casilla nativa (teclado y lector), emoji y texto grandes. */
function opcion(tipo, nombre, { id, emoji, texto, ayuda, ejemplos }) {
  const label = el("label", "opcion");
  const input = el("input", "opcion-input");
  input.type = tipo;
  input.name = nombre;
  input.value = id;
  const icono = el("span", "opcion-emoji", emoji);
  icono.setAttribute("aria-hidden", "true");
  const cuerpo = el("span", "opcion-cuerpo");
  cuerpo.append(el("span", "opcion-texto", texto));
  const extra = ejemplos ?? ayuda;
  if (extra) cuerpo.append(el("span", "opcion-ayuda", extra));
  cuerpo.append(el("span", "opcion-estado"));  // "Ya te gusta" / "La evitas"
  const marca = el("span", `opcion-marca opcion-marca-${tipo}`);
  marca.setAttribute("aria-hidden", "true");
  label.append(input, icono, cuerpo, marca);
  return label;
}

function pintarOpciones() {
  $("opciones-genero").append(...GENEROS.map((o) => opcion("radio", "genero", o)));
  $("opciones-gustan").append(...FAMILIAS.map((o) => opcion("checkbox", "gustan", o)));
  $("opciones-rechazo").append(...FAMILIAS.map((o) => opcion("checkbox", "rechazo", o)));
  $("opciones-momento").append(...MOMENTOS.map((o) => opcion("radio", "momento", o)));
  $("opciones-temporadas").append(...TEMPORADAS.map((o) => opcion("checkbox", "temporadas", o)));
  $("opciones-intensidad").append(...INTENSIDADES.map((o) => opcion("radio", "intensidad", o)));
}

const marcadas = (nombre) => [...form.querySelectorAll(`input[name="${nombre}"]:checked`)].map((i) => i.value);
/** Valor elegido, o null si aún no se respondió ("" = "Me da igual" / "Ambos"). */
const elegida = (nombre) => form.querySelector(`input[name="${nombre}"]:checked`)?.value ?? null;

/**
 * Límite de 3 por pregunta y familias excluyentes: una familia marcada como "te gusta" no
 * se puede marcar como "evitar" (y al revés). Se desactiva la tarjeta y se dice por qué.
 */
function aplicarLimites() {
  const gustan = marcadas("gustan");
  const rechazo = marcadas("rechazo");
  for (const [nombre, propias, otras, aviso, motivo] of [
    ["gustan", gustan, rechazo, "limite-gustan", "La evitas"],
    ["rechazo", rechazo, gustan, "limite-rechazo", "Ya te gusta"],
  ]) {
    const lleno = propias.length >= MAX_FAMILIAS;
    for (const input of form.querySelectorAll(`input[name="${nombre}"]`)) {
      const enLaOtra = otras.includes(input.value);
      input.disabled = !input.checked && (lleno || enLaOtra);
      const tarjetaOpcion = input.closest(".opcion");
      tarjetaOpcion.classList.toggle("desactivada", input.disabled);
      tarjetaOpcion.querySelector(".opcion-estado").textContent = enLaOtra ? motivo : "";
    }
    $(aviso).textContent = lleno ? `Ya elegiste ${MAX_FAMILIAS}; desmarca una para cambiarla.` : "";
  }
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
  actualizarNavegacion();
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

// ------------------------------------------------------------- pasos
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

/** Qué falta para poder seguir, dicho como instrucción (vacío si ya se puede). */
const PISTAS = {
  genero: "Elige una opción para continuar.",
  gustan: "Elige al menos una familia, o vuelve atrás y añade un perfume que te guste.",
  cuando: "Elige de día, de noche o ambos para continuar.",
  intensidad: "Elige una opción para continuar.",
};

function actualizarNavegacion() {
  const f = leerFormulario();
  const { id } = PASOS[pasoActual];
  const ultimo = pasoActual === N - 1;
  const puede = puedeAvanzar(id, f);

  // En un paso opcional sin respuesta, "Omitir" ocupa el lugar de "Siguiente" (harían lo mismo)
  const omitible = pasoOpcional(id, f) && !pasoRespondido(id, f);
  $("boton-atras").hidden = pasoActual === 0;
  $("boton-omitir").hidden = !omitible;
  const siguiente = $("boton-siguiente");
  siguiente.hidden = omitible;
  siguiente.disabled = !puede;
  siguiente.textContent = ultimo ? "Ver sugerencias" : "Siguiente pregunta";
  $("pista-paso").textContent = puede ? "" : PISTAS[id] ?? "";
  $("boton-ver-ya").hidden = !(yaTermino && !ultimo && PASOS.every((p) => puedeAvanzar(p.id, f)));
  $("ayuda-gustan-opcional").hidden = anclas.length === 0;

  // Progreso: preguntas ya completadas antes de la actual
  const avance = Math.round((pasoActual / N) * 100);
  $("contador-paso").textContent = `Pregunta ${pasoActual + 1} / ${N}`;
  $("porcentaje-paso").textContent = `${avance}%`;
  const barra = $("barra-progreso");
  barra.setAttribute("aria-valuenow", String(avance));
  barra.setAttribute("aria-valuetext", `Pregunta ${pasoActual + 1} de ${N}`);
  barra.style.setProperty("--avance", `${avance}%`);
}

function subirAlInicio() {
  window.scrollTo({ top: 0, behavior: sinMovimiento.matches ? "auto" : "smooth" });
}

function mostrarPantalla(nombre) {
  for (const [clave, p] of Object.entries(pantallas)) p.hidden = clave !== nombre;
}

/** Muestra el paso `i`. `historial`: "push" (navegación nueva), "replace" o null (popstate). */
function irAPaso(i, { enfocar = true, historial = "push" } = {}) {
  pasoActual = Math.max(0, Math.min(N - 1, i));
  mostrarPantalla("asistente");
  secciones.forEach((s, j) => { s.hidden = j !== pasoActual; });
  mostrarErrores([]);
  actualizarNavegacion();
  if (historial) history[`${historial}State`]({ vista: "paso", paso: pasoActual }, "");
  if (!enfocar) return;
  $("anuncio-paso").textContent = `Pregunta ${pasoActual + 1} de ${N}`;
  subirAlInicio();
  secciones[pasoActual].querySelector(".paso-titulo").focus({ preventScroll: true });
}

function mostrarErrores(errores) {
  const caja = $("errores");
  caja.replaceChildren(...errores.map((t) => el("p", null, t)));
  caja.hidden = errores.length === 0;
  if (errores.length) caja.focus();
}

form.addEventListener("change", () => {
  aplicarLimites();
  actualizarNavegacion();
});

// "Siguiente pregunta" (y Enter dentro del paso) envía el formulario
form.addEventListener("submit", (ev) => {
  ev.preventDefault();
  if (!puedeAvanzar(PASOS[pasoActual].id, leerFormulario())) return;
  if (pasoActual === N - 1) terminar();
  else irAPaso(pasoActual + 1);
});
$("boton-omitir").addEventListener("click", () => irAPaso(pasoActual + 1));
$("boton-atras").addEventListener("click", () => irAPaso(pasoActual - 1));
$("boton-ver-ya").addEventListener("click", terminar);

window.addEventListener("popstate", (ev) => {
  const s = ev.state;
  if (s?.vista === "resultados" && !$("secciones").childElementCount) return irAPaso(N - 1, { historial: "replace" });
  if (s?.vista === "resultados") {
    mostrarPantalla("resultados");
    return $("titulo-resultados").focus({ preventScroll: true });
  }
  irAPaso(s?.paso ?? 0, { historial: null });
});

// ------------------------------------------------------------- carga
function mostrarErrorCarga(e) {
  console.error(e);
  const que = e.archivo ? `No se pudo descargar ${e.archivo} (${e.motivo}).` : "No se pudo cargar el catálogo.";
  estado.textContent = `${que} Comprueba tu conexión y pulsa «Reintentar».`;
  if (!catalogo) entradaAncla.placeholder = "Catálogo no disponible";
  $("caja-reintentar").hidden = false;
  if (!pantallas.buscando.hidden) mostrarPantalla("asistente");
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
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

async function terminar() {
  const f = leerFormulario();
  const errores = validar(f);
  if (errores.length) {
    // No debería pasar (cada paso lo exige), pero si pasa se lleva a la pregunta que falta
    const falta = PASOS.findIndex((p) => !puedeAvanzar(p.id, f));
    if (falta >= 0) irAPaso(falta);
    return mostrarErrores(errores);
  }
  const mia = ++peticion;
  mostrarPantalla("buscando");
  subirAlInicio();
  try {
    await Promise.all([motorListo, espera(PAUSA_BUSCANDO_MS)]);
  } catch { return; }  // el error ya se muestra con «Reintentar»
  if (mia !== peticion) return;
  let res;
  try {
    res = motor.cuestionario(armarRespuestas(f));
  } catch (e) {
    console.error(e);
    irAPaso(N - 1);
    return mostrarErrores(["No pudimos calcular sugerencias con esas respuestas. Revisa la selección e inténtalo de nuevo."]);
  }
  yaTermino = true;
  pintarResultados(res, f);
}

function pintarResumen(f) {
  const dl = $("resumen-respuestas");
  dl.replaceChildren(...PASOS.map((p, i) => {
    const fila = el("div", "resumen-fila");
    const dd = el("dd");
    const cambiar = el("button", "boton-texto boton-cambiar", "Cambiar");
    cambiar.type = "button";
    cambiar.setAttribute("aria-label", `Cambiar: ${p.corto}`);
    cambiar.addEventListener("click", () => irAPaso(i));
    dd.append(el("span", "resumen-valor", resumenPaso(p.id, f)), cambiar);
    fila.append(el("dt", null, p.corto), dd);
    return fila;
  }));
}

function pintarResultados(res, f) {
  const aviso = $("aviso-sin-ancla");
  aviso.textContent = AVISO_SIN_ANCLA;
  aviso.hidden = !res.sin_ancla;
  pintarResumen(f);

  const cont = $("secciones");
  cont.replaceChildren();
  for (const s of SECCIONES) {
    const lista = res.secciones[s.id] ?? [];
    const sec = el("section", "seccion");
    const idTitulo = `seccion-${s.id === "Populares" ? "populares" : "radar"}`;
    sec.setAttribute("aria-labelledby", idTitulo);
    const h2 = el("h2", null, s.titulo);
    h2.id = idTitulo;
    sec.append(h2, el("p", "nota", s.nota));
    if (!lista.length) {
      sec.append(el("p", "nota", "No hay sugerencias en esta sección con tus respuestas."));
    } else {
      const ol = el("ol", "lista");
      ol.append(...lista.map((r) => tarjeta(r, {
        catalogo,
        conSeccion: false,  // ya están agrupados por sección
        frases: frasesPorqueCuestionario(r.coincidencias, f.anclas, motor.notasCaracteristicas(r.id, NOTAS_PROPIAS_PEDIDAS)),
        accion: { texto: "Ver parecidos a este", aria: `Ver parecidos a este: ${r.nombre} de ${r.marca}`, href: `./?id=${r.id}` },
      })));
      sec.append(ol);
    }
    cont.append(sec);
  }
  mostrarPantalla("resultados");
  history.pushState({ vista: "resultados" }, "");
  subirAlInicio();
  $("titulo-resultados").focus({ preventScroll: true });
}

// "Repetir" vuelve a la primera pregunta con todo lo respondido
$("repetir").addEventListener("click", () => irAPaso(0));
$("reintentar").addEventListener("click", iniciar);

pintarOpciones();
aplicarLimites();
irAPaso(0, { enfocar: false, historial: "replace" });
iniciar();
