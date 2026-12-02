// Selector de modo claro/oscuro. Claro por defecto (decisión del autor, no se sigue al
// sistema); al pulsar se fija <html data-tema="oscuro|claro"> y se guarda en localStorage.
// Un script en línea del <head> aplica lo guardado antes de pintar (sin parpadeo).

const CLAVE = "tema";
const raiz = document.documentElement;
const boton = document.getElementById("cambiar-tema");

const esOscuro = () => raiz.dataset.tema === "oscuro";

function pintar() {
  const oscuro = esOscuro();
  boton.setAttribute("aria-pressed", String(oscuro));
  boton.querySelector(".boton-tema-icono").textContent = oscuro ? "☀️" : "🌙";
}

if (boton) {
  boton.addEventListener("click", () => {
    const tema = esOscuro() ? "claro" : "oscuro";
    raiz.dataset.tema = tema;
    try { localStorage.setItem(CLAVE, tema); } catch { /* modo privado: solo para esta visita */ }
    pintar();
  });
  pintar();
  boton.hidden = false;
}
