// Pestañas de "Cómo funciona": "En pocas palabras" / "Detalle técnico".
// Mejora progresiva: sin JavaScript se ven las dos partes seguidas. Con él, una pestaña a la
// vez (patrón ARIA tabs: flechas, Inicio y Fin) y la URL recuerda cuál (#general / #tecnico).

const lista = document.querySelector(".pestanas");
const pestanas = [...lista.querySelectorAll('[role="tab"]')];
const paneles = pestanas.map((p) => document.getElementById(p.getAttribute("aria-controls")));

function activar(i, { foco = false, actualizarUrl = true } = {}) {
  pestanas.forEach((p, j) => {
    const activa = i === j;
    p.setAttribute("aria-selected", String(activa));
    p.tabIndex = activa ? 0 : -1;
    paneles[j].hidden = !activa;
  });
  if (foco) pestanas[i].focus();
  if (actualizarUrl) history.replaceState(null, "", `#${paneles[i].id}`);
}

/** Pestaña que corresponde a un ancla: el panel mismo o algo dentro de él (#limites…). */
function indiceDeAncla(hash) {
  const destino = hash.length > 1 && document.getElementById(decodeURIComponent(hash.slice(1)));
  const i = destino ? paneles.findIndex((p) => p.contains(destino)) : -1;
  return { i, destino };
}

pestanas.forEach((p, i) => {
  p.addEventListener("click", () => {
    activar(i);
    // Las pestañas se quedan fijas arriba: si ya se bajó, la otra parte se ve desde su inicio
    if (lista.getBoundingClientRect().top <= 1) lista.scrollIntoView({ block: "start" });
  });
  p.addEventListener("keydown", (ev) => {
    const n = pestanas.length;
    const siguiente = { ArrowRight: (i + 1) % n, ArrowLeft: (i - 1 + n) % n, Home: 0, End: n - 1 }[ev.key];
    if (siguiente === undefined) return;
    ev.preventDefault();
    activar(siguiente, { foco: true });
  });
});

// Enlaces internos (p. ej. "Ver el detalle técnico") abren su pestaña y van al principio
document.addEventListener("click", (ev) => {
  const a = ev.target.closest('a[href^="#"]');
  if (!a) return;
  const { i, destino } = indiceDeAncla(a.getAttribute("href"));
  if (i < 0) return;
  ev.preventDefault();
  activar(i, { actualizarUrl: false });
  history.pushState(null, "", a.getAttribute("href"));
  const objetivo = destino === paneles[i] ? lista : destino;
  objetivo.scrollIntoView({ behavior: "smooth", block: "start" });
  if (destino === paneles[i]) pestanas[i].focus({ preventScroll: true });
});

function desdeUrl() {
  const { i, destino } = indiceDeAncla(location.hash);
  activar(Math.max(i, 0), { actualizarUrl: false });
  if (i >= 0 && destino !== paneles[i]) destino.scrollIntoView();
}

lista.hidden = false;
document.body.classList.add("con-pestanas");  // el título de cada panel ya lo dice la pestaña
for (const panel of paneles) panel.tabIndex = 0;  // el panel es enfocable (patrón ARIA tabs)
window.addEventListener("popstate", desdeUrl);
desdeUrl();
