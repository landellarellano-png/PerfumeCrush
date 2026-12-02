// Interacción de la página "parecidos a uno".
// Todo texto que viene de los datos se inserta con textContent (nunca innerHTML).

import { cargarEnDosFases } from "./motor.js";
import { frasesPorque, lineaMarca, tituloOtrasVersiones } from "./formato.js";
import { chips, crearBuscador, el, frasco, tarjeta } from "./componentes.js";
import { estiloFamilia } from "./familias.js";

const $ = (id) => document.getElementById(id);
const entrada = $("busqueda");
const estado = $("estado-carga");

let catalogo = null;     // fase 1: basta para buscar
let motor = null;        // fase 2: hace falta para recomendar
let motorListo = null;   // promesa de la fase 2
let peticion = 0;        // la última petición de parecidos gana

// ------------------------------------------------------------- carga
/** Dice qué archivo falló y cómo resolverlo (sin conexión, servidor o archivo dañado). */
function mostrarErrorCarga(e) {
  console.error(e);
  const que = e.archivo ? `No se pudo descargar ${e.archivo} (${e.motivo}).` : "No se pudo cargar el catálogo.";
  estado.textContent = `${que} Comprueba tu conexión y pulsa «Reintentar».`;
  if (!catalogo) entrada.placeholder = "Catálogo no disponible";
  $("caja-reintentar").hidden = false;
}

// Carga en dos fases: el buscador se habilita con catalogo.json (~0.1 MB) mientras
// modelo.bin (~1.3 MB) sigue bajando; las recomendaciones esperan al modelo.
async function iniciar() {
  const t0 = performance.now();
  $("caja-reintentar").hidden = true;
  catalogo = null;
  motor = null;
  entrada.disabled = true;
  entrada.placeholder = "Cargando catálogo…";
  estado.textContent = "Cargando el catálogo de perfumes…";
  const fases = cargarEnDosFases("public/data/");
  motorListo = fases.motor.then((m) => {
    motor = m;
    console.info(`PerfumeCrush: modelo listo en ${Math.round(performance.now() - t0)} ms`, m.version);
    return m;
  });
  try {
    catalogo = await fases.catalogo;
  } catch (e) {
    return mostrarErrorCarga(e);
  }
  console.info(`PerfumeCrush: catálogo listo en ${Math.round(performance.now() - t0)} ms`);
  motorListo.catch(mostrarErrorCarga);
  entrada.disabled = false;
  entrada.placeholder = "Ej.: Sauvage, La Vie Est Belle, Baccarat…";
  estado.textContent = "";

  // Enlace directo: ?id=123 muestra los parecidos de ese perfume
  const id = new URLSearchParams(location.search).get("id");
  if (id) mostrarParecidos(Number(id), { actualizarUrl: false });
  else entrada.focus();
}

// ------------------------------------------------------ autocompletar
crearBuscador({
  entrada,
  lista: $("sugerencias"),
  estado,
  catalogo: () => catalogo,
  alElegir: (f) => {
    entrada.value = `${f.nombre} — ${f.marca}`;
    mostrarParecidos(f.id);
  },
});

// -------------------------------------------------------- resultados
function tarjetaParecido(r, referencia) {
  return tarjeta(r, {
    catalogo,
    frases: frasesPorque(r.coincidencias, referencia),
    accion: {
      texto: "Ver parecidos a este",
      aria: `Ver parecidos a este: ${r.nombre} de ${r.marca}`,
      alPulsar: () => {
        entrada.value = `${r.nombre} — ${r.marca}`;
        mostrarParecidos(r.id);
      },
    },
  });
}

async function mostrarParecidos(id, { actualizarUrl = true } = {}) {
  const mia = ++peticion;
  if (!motor) {
    estado.textContent = "Preparando las recomendaciones…";
    try { await motorListo; } catch { return; }  // el error ya se muestra con «Reintentar»
    if (mia !== peticion) return;                  // mientras tanto se pidió otro perfume
  }
  let res;
  try {
    res = motor.parecidos(id);
  } catch {
    estado.textContent = "No encontramos ese perfume.";
    return;
  }
  const { referencia: ref, resultados, otras_versiones: otras } = res;

  const cajaRef = $("referencia");
  const afinar = el("a", "afinar", "Afinar con unas preguntas");
  afinar.href = `cuestionario.html?ancla=${ref.id}`;
  afinar.setAttribute("aria-label", `Afinar con unas preguntas, partiendo de ${ref.nombre}`);
  const cuerpoRef = el("div", "referencia-cuerpo");
  cuerpoRef.append(
    el("p", "r-etiqueta", "Parecidos a"),
    el("p", "r-nombre", ref.nombre),
    el("p", "r-marca", lineaMarca(ref, catalogo.generoSiHomonimo(ref.id))),
    chips(ref),
    afinar,
  );
  cajaRef.replaceChildren(frasco(ref.familia_dominante, "referencia-frasco"), cuerpoRef);
  cajaRef.style.setProperty("--color-familia", `var(--fam-${estiloFamilia(ref.familia_dominante).color})`);

  $("lista-parecidos").replaceChildren(...resultados.map((r) => tarjetaParecido(r, ref.nombre)));

  const det = $("otras-versiones");
  det.hidden = otras.length === 0;
  det.open = false;
  $("titulo-otras").textContent = tituloOtrasVersiones(otras.length);
  $("lista-otras").replaceChildren(...otras.map((r) => tarjetaParecido(r, ref.nombre)));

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
