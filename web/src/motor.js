// PerfumeCrush — motor de recomendación en el navegador (sin dependencias, sin build).
// Reproduce exactamente la referencia Python (ml/src/perfumecrush/web_referencia.py);
// lo comprueban los golden tests (web/tests). API documentada en web/src/API.md.

const TIPOS = { float32: Float32Array, uint32: Uint32Array, uint16: Uint16Array, uint8: Uint8Array };
const SIN_FAMILIA = 255;

/** Normaliza texto para buscar: minúsculas y sin acentos. */
export function normalizar(texto) {
  return texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/** Error de descarga o de formato de un artefacto: dice qué archivo falló y por qué. */
export class ErrorCarga extends Error {
  constructor(archivo, motivo) {
    super(`No se pudo cargar ${archivo} (${motivo})`);
    this.name = "ErrorCarga";
    this.archivo = archivo;
    this.motivo = motivo;
  }
}

async function descargar(base, archivo, como) {
  let r;
  try { r = await fetch(base + archivo); }
  catch { throw new ErrorCarga(archivo, "sin conexión"); }
  if (!r.ok) throw new ErrorCarga(archivo, `error ${r.status} del servidor`);
  try { return como === "json" ? await r.json() : await r.arrayBuffer(); }
  catch { throw new ErrorCarga(archivo, "archivo dañado o incompleto"); }
}

/** Comprueba que los tres artefactos son coherentes entre sí antes de usarlos. */
function validarArtefactos(manifest, buffer, catalogo) {
  if (!manifest?.arrays || !Number.isInteger(manifest.n))
    throw new ErrorCarga("manifest.json", "formato no válido");
  const fin = Math.max(...Object.values(manifest.arrays).map(v => v.offset + v.nbytes));
  if (buffer.byteLength < fin)
    throw new ErrorCarga("modelo.bin", "archivo incompleto o de otra versión");
  if (!Array.isArray(catalogo?.id) || catalogo.id.length !== manifest.n)
    throw new ErrorCarga("catalogo.json", "no coincide con el modelo");
}

/** Comprueba catalogo.json por sí solo (fase 1 de la carga). */
function validarCatalogo(datos) {
  const n = datos?.id?.length;
  if (!n || ["nombre", "marca", "anio", "people", "genero"].some(k => datos[k]?.length !== n))
    throw new ErrorCarga("catalogo.json", "formato no válido o de otra versión");
}

/** Descarga solo catalogo.json (~0.1 MB): basta para el autocompletar. */
export async function cargarCatalogo(base = "./public/data/") {
  const datos = await descargar(base, "catalogo.json", "json");
  validarCatalogo(datos);
  return new Catalogo(datos);
}

/**
 * Carga en dos fases y devuelve dos promesas: `catalogo` (al llegar catalogo.json: ya se
 * puede buscar) y `motor` (al llegar también manifest.json y modelo.bin: ya se puede
 * recomendar). El modelo se pide DESPUÉS del catálogo para no repartir el ancho de banda:
 * medido con 4G lenta, en paralelo el buscador tardaba 2.5 s; en serie, ~1.5 s.
 * Ambas rechazan con ErrorCarga si algo falla.
 */
export function cargarEnDosFases(base = "./public/data/") {
  const catalogo = cargarCatalogo(base);
  const motor = catalogo.then((cat) => Promise.all([
    descargar(base, "manifest.json", "json"),
    descargar(base, "modelo.bin", "binario"),
  ]).then(([manifest, buffer]) => {
    validarArtefactos(manifest, buffer, cat.datos);
    return new Motor(manifest, buffer, cat);
  }));
  // Evita avisos de "promesa rechazada sin manejar": quien llama espera ambas y trata el error
  catalogo.catch(() => {});
  motor.catch(() => {});
  return { catalogo, motor };
}

/** Descarga todo y crea el motor (equivale a esperar la fase 2 de cargarEnDosFases). */
export async function cargarMotor(base = "./public/data/") {
  return cargarEnDosFases(base).motor;
}

const GENEROS = ["femenino", "masculino", "unisex"];

/** Catálogo de textos: búsqueda y fichas. Funciona sin modelo.bin. */
export class Catalogo {
  /** @param {object} datos contenido de catalogo.json (columnar) */
  constructor(datos) {
    this.datos = datos;
    this.n = datos.id.length;
    this.idAFila = new Map(datos.id.map((id, f) => [id, f]));
    this.textos = datos.id.map((_, f) => normalizar(`${datos.marca[f]} ${datos.nombre[f]}`));
    // Homónimos: misma marca y mismo nombre (sin acentos ni mayúsculas) en más de un perfume
    const claves = datos.id.map((_, f) => normalizar(`${datos.marca[f]}\u0000${datos.nombre[f]}`).trim());
    const cuenta = new Map();
    for (const c of claves) cuenta.set(c, (cuenta.get(c) ?? 0) + 1);
    this.esHomonimo = claves.map(c => cuenta.get(c) > 1);
  }

  fila(id) {
    const f = this.idAFila.get(Number(id));
    if (f === undefined) throw new Error(`Perfume desconocido: ${id}`);
    return f;
  }

  ficha(f) {
    const d = this.datos;
    return { id: d.id[f], nombre: d.nombre[f], marca: d.marca[f], anio: d.anio[f] };
  }

  /**
   * Autocompletar: perfumes cuyo "marca nombre" contiene todas las palabras de `texto`
   * (sin distinguir mayúsculas ni acentos). Orden: más votados primero.
   */
  buscar(texto, k = 10) {
    const palabras = normalizar(texto ?? "").split(/\s+/).filter(Boolean);
    if (!palabras.length) return [];
    const hits = [];
    for (let f = 0; f < this.n; f++) {
      if (palabras.every(p => this.textos[f].includes(p))) hits.push(f);
    }
    const votos = this.datos.people;
    hits.sort((x, y) => (votos[y] - votos[x]) || (x - y));
    return hits.slice(0, k).map(f => this.ficha(f));
  }

  /**
   * Género ("femenino" | "masculino" | "unisex") solo si el perfume tiene homónimos
   * (misma marca y nombre); si no, null. Sirve para distinguirlos en la interfaz.
   */
  generoSiHomonimo(id) {
    const f = this.fila(id);
    return this.esHomonimo[f] ? GENEROS[this.datos.genero[f]] : null;
  }
}

export class Motor {
  /**
   * @param {object} manifest  contenido de manifest.json
   * @param {ArrayBuffer} buffer contenido de modelo.bin
   * @param {Catalogo|object} catalogo  Catalogo o contenido de catalogo.json
   */
  constructor(manifest, buffer, catalogo) {
    this.m = manifest;
    this.catalogo = catalogo instanceof Catalogo ? catalogo : new Catalogo(catalogo);
    this.cat = this.catalogo.datos;
    this.a = {};
    for (const [k, v] of Object.entries(manifest.arrays)) {
      const T = TIPOS[v.dtype];
      this.a[k] = new T(buffer, v.offset, v.nbytes / T.BYTES_PER_ELEMENT);
    }
    this.n = manifest.n;
    this.d = manifest.d;
    this.na = manifest.n_acordes;
    this.famIdx = Object.fromEntries(manifest.familias.map((F, i) => [F, i]));
  }

  /** Versión de los artefactos (commit y hashes). */
  get version() { return this.m.version; }

  /** Familias que puede elegir el usuario, en el orden del cuestionario. */
  get familias() { return [...this.m.familias]; }

  /** Atribución obligatoria de los datos (CC BY-NC-SA 4.0). */
  get atribucion() { return this.m.atribucion; }

  /** Autocompletar (delegado en el catálogo). */
  buscar(texto, k = 10) { return this.catalogo.buscar(texto, k); }

  /** Género si hay homónimos (delegado en el catálogo). */
  generoSiHomonimo(id) { return this.catalogo.generoSiHomonimo(id); }

  // ------------------------------------------------------ "parecidos a uno"
  /**
   * Los k perfumes más parecidos a `id`, sin su colección y con máx. 2 por colección.
   * Devuelve también "otras versiones de esta línea" (resto de su colección).
   */
  parecidos(id, { k = this.m.k } = {}) {
    const q = this.fila(id);
    const ref = this.filaDensa(q);
    const s = this.similitud(ref);
    const colQ = this.a.coleccion[q];
    const valido = f => f !== q && this.a.coleccion[f] !== colQ;
    const filas = this.conTope(this.orden(s), valido, k);
    const otras = [];
    for (let f = 0; f < this.n; f++) if (f !== q && this.a.coleccion[f] === colQ) otras.push(f);
    otras.sort((x, y) => (s[y] - s[x]) || (x - y));
    const refA = new Set(), refN = new Set();
    this.recorrerFila(q, j => (j < this.na ? refA : refN).add(j));
    const coinc = f => this.coincidencias(f, ref, refA, refN);
    return {
      referencia: this.resultado(q, null),
      resultados: filas.map(f => this.resultado(f, coinc(f))),
      otras_versiones: otras.map(f => this.resultado(f, coinc(f))),
    };
  }

  // ---------------------------------------------------------- cuestionario
  /**
   * Recomendaciones del cuestionario. `respuestas`:
   *   genero ("femenino"|"masculino"|"indiferente"), familias_gustan [], familias_rechazo [],
   *   temporadas [] ("winter"|"spring"|"summer"|"autumn"), momento ("day"|"night"|null),
   *   intensidad ("suave"|"moderada"|"intensa"|null), anclas [] (ids de perfumes).
   * Hace falta al menos una familia o un ancla.
   */
  cuestionario(respuestas, { k = this.m.k } = {}) {
    const resp = this.validar(respuestas);
    const { score, u } = this.puntuar(resp);
    const top = this.conTope(this.orden(score), f => Number.isFinite(score[f]), k);
    const secciones = this.secciones(score, this.m.k_seccion);
    const refA = new Set(), refN = new Set();
    for (const f of resp.anclas) this.recorrerFila(f, j => (j < this.na ? refA : refN).add(j));
    for (const F of resp.familias_gustan) for (const c of this.m.familia_columnas[this.famIdx[F]]) refA.add(c);
    const coinc = f => this.coincidencias(f, u, refA, refN);
    return {
      resultados: top.map(f => this.resultado(f, coinc(f))),
      secciones: Object.fromEntries(Object.entries(secciones).map(([s, fs]) => [s, fs.map(f => this.resultado(f, coinc(f)))])),
      sin_ancla: resp.anclas.length === 0,
    };
  }

  /**
   * Las `n` notas que más pesan en el vector del perfume (weight/100 × IDF, normalizado):
   * las más presentes y a la vez menos comunes. Nombres originales (inglés), como en
   * `coincidencias`. Sirve para un "porqué" que distinga resultados sin ancla.
   */
  notasCaracteristicas(id, n = 3) {
    const xs = [];
    this.recorrerFila(this.fila(id), (dim, j) => { if (dim >= this.na) xs.push([dim, this.a.ab_data[j]]); });
    xs.sort((x, y) => (y[1] - x[1]) || (x[0] - y[0]));
    return xs.slice(0, n).map(([dim]) => this.m.notas[dim - this.na]);
  }

  // ================================================================ interno
  fila(id) { return this.catalogo.fila(id); }

  validar(r) {
    const lista = (x, nombre) => {
      if (x == null) return [];
      if (!Array.isArray(x)) throw new Error(`${nombre} debe ser una lista`);
      return x;
    };
    const resp = {
      genero: r.genero ?? "indiferente",
      familias_gustan: lista(r.familias_gustan, "familias_gustan"),
      familias_rechazo: lista(r.familias_rechazo, "familias_rechazo"),
      temporadas: lista(r.temporadas, "temporadas"),
      momento: r.momento ?? null,
      intensidad: r.intensidad ?? null,
      anclas: lista(r.anclas, "anclas").map(id => this.fila(id)),
    };
    if (!["femenino", "masculino", "indiferente"].includes(resp.genero)) throw new Error(`genero no válido: ${resp.genero}`);
    for (const F of [...resp.familias_gustan, ...resp.familias_rechazo])
      if (!(F in this.famIdx)) throw new Error(`Familia desconocida: ${F}`);
    for (const t of resp.temporadas) if (!this.m.temporadas.includes(t)) throw new Error(`Temporada no válida: ${t}`);
    if (resp.momento !== null && !this.m.momentos.includes(resp.momento)) throw new Error(`momento no válido: ${resp.momento}`);
    if (resp.intensidad !== null && !(resp.intensidad in this.m.objetivo_intensidad)) throw new Error(`intensidad no válida: ${resp.intensidad}`);
    if (!resp.familias_gustan.length && !resp.anclas.length) throw new Error("Hace falta al menos una familia o un perfume de referencia");
    return resp;
  }

  recorrerFila(f, fn) {
    const { ab_indptr, ab_indices } = this.a;
    for (let j = ab_indptr[f]; j < ab_indptr[f + 1]; j++) fn(ab_indices[j], j);
  }

  filaDensa(f) {
    const v = new Float32Array(this.d);
    this.recorrerFila(f, (dim, j) => { v[dim] = this.a.ab_data[j]; });
    return v;
  }

  similitud(u) {
    const { ab_indptr, ab_indices, ab_data } = this.a;
    const s = new Float64Array(this.n);
    for (let i = 0; i < this.n; i++) {
      let acc = 0;
      for (let j = ab_indptr[i]; j < ab_indptr[i + 1]; j++) acc += ab_data[j] * u[ab_indices[j]];
      s[i] = acc;
    }
    return s;
  }

  /** Índices ordenados por puntuación descendente; empate -> menor índice. */
  orden(score) {
    const idx = Array.from({ length: this.n }, (_, i) => i);
    idx.sort((x, y) => {
      const sx = score[x], sy = score[y];
      if (sx === sy) return x - y;
      if (sx === -Infinity) return 1;
      if (sy === -Infinity) return -1;
      return sy - sx;
    });
    return idx;
  }

  conTope(orden, valido, k) {
    const col = this.a.coleccion, maxc = this.m.max_por_coleccion;
    const conteo = new Map(), out = [];
    for (const f of orden) {
      if (!valido(f)) continue;
      const c = conteo.get(col[f]) ?? 0;
      if (c < maxc) { conteo.set(col[f], c + 1); out.push(f); if (out.length === k) break; }
    }
    return out;
  }

  puntuar(resp) {
    const { a, m } = this, p = m.pesos, n = this.n, d = this.d;
    const u = new Float32Array(d);
    const media = (vectores) => {
      const v = new Float32Array(d);
      for (const x of vectores) for (let j = 0; j < d; j++) v[j] += x[j];
      for (let j = 0; j < d; j++) v[j] /= vectores.length;
      return v;
    };
    if (resp.familias_gustan.length) {
      const protos = resp.familias_gustan.map(F => a.prototipos.subarray(this.famIdx[F] * d, (this.famIdx[F] + 1) * d));
      const v = media(protos);
      for (let j = 0; j < d; j++) u[j] += p.w_fam * v[j];
    }
    if (resp.anclas.length) {
      const v = media(resp.anclas.map(f => this.filaDensa(f)));
      for (let j = 0; j < d; j++) u[j] += p.w_anc * v[j];
    }
    let norma = 0;
    for (let j = 0; j < d; j++) norma += u[j] * u[j];
    norma = Math.sqrt(norma);
    for (let j = 0; j < d; j++) u[j] /= norma;
    const sim = this.similitud(u);

    // Rechazo: máximo strength/100 entre los acordes de las familias rechazadas
    const cols = new Set(resp.familias_rechazo.flatMap(F => m.familia_columnas[this.famIdx[F]]));
    const rej = new Float64Array(n);
    if (cols.size) {
      const { acc_indptr, acc_indices, acc_strength } = a;
      for (let i = 0; i < n; i++) {
        let mx = 0;
        for (let j = acc_indptr[i]; j < acc_indptr[i + 1]; j++)
          if (cols.has(acc_indices[j]) && acc_strength[j] > mx) mx = acc_strength[j];
        rej[i] = mx / 100;
      }
    }

    // Contexto: media de los componentes respondidos
    const tIdx = resp.temporadas.map(t => m.temporadas.indexOf(t));
    const mIdx = resp.momento ? m.momentos.indexOf(resp.momento) : -1;
    const obj = resp.intensidad ? m.objetivo_intensidad[resp.intensidad] : null;
    const nComp = (tIdx.length > 0) + (mIdx >= 0) + (obj !== null);

    const anclas = new Set(resp.anclas);
    const colsAncla = new Set(resp.anclas.map(f => a.coleccion[f]));
    const score = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let ctx = 0;
      if (nComp) {
        let c = 0;
        if (tIdx.length) { let s = 0; for (const t of tIdx) s += a.frac_temporada[i * 4 + t]; c += s; }
        if (mIdx >= 0) c += a.frac_momento[i * 2 + mIdx];
        if (obj !== null) c += 1 - Math.abs(a.sillage_norm[i] - obj);
        ctx = c / nComp;
      }
      let ok = rej[i] < m.umbral_rechazo_duro;
      if (resp.genero === "femenino") ok &&= a.genero[i] !== 1;
      else if (resp.genero === "masculino") ok &&= a.genero[i] !== 0;
      if (anclas.has(i) || colsAncla.has(a.coleccion[i])) ok = false;
      score[i] = ok ? sim[i] + p.lambda_ctx * ctx - p.lambda_rej * rej[i] + p.lambda_q * a.calidad[i] : -Infinity;
    }
    return { score, u };
  }

  secciones(score, k) {
    const niv = this.a.nivel_popularidad, col = this.a.coleccion, maxc = this.m.max_por_coleccion;
    const secc = Object.entries(this.m.secciones);
    const out = Object.fromEntries(secc.map(([s]) => [s, []])), conteo = new Map();
    for (const f of this.orden(score)) {
      if (!Number.isFinite(score[f]) || secc.every(([s]) => out[s].length === k)) break;
      for (const [s, nivel] of secc) {
        const c = conteo.get(col[f]) ?? 0;
        if (niv[f] === nivel && out[s].length < k && c < maxc) { conteo.set(col[f], c + 1); out[s].push(f); }
      }
    }
    return out;
  }

  coincidencias(f, refVec, refA, refN) {
    const ca = [], cn = [];
    this.recorrerFila(f, (dim, j) => {
      const contrib = refVec[dim] * this.a.ab_data[j];
      if (dim < this.na) { if (refA.has(dim)) ca.push([dim, contrib]); }
      else if (refN.has(dim)) cn.push([dim, contrib]);
    });
    const ordenar = xs => xs.sort((x, y) => (y[1] - x[1]) || (x[0] - y[0]));
    return {
      acordes: { compartidos: ordenar(ca).map(([dim]) => this.m.acordes_es[dim]), n_compartidos: ca.length, total_referencia: refA.size },
      notas: { compartidos: ordenar(cn).map(([dim]) => this.m.notas[dim - this.na]), n_compartidos: cn.length, total_referencia: refN.size },
    };
  }

  etiquetaTemporada(f) {
    const v = this.a.votos_temporada.subarray(f * 4, f * 4 + 4);
    const total = v[0] + v[1] + v[2] + v[3];
    if (!total) return null;
    const { pct_minimo, max_temporadas } = this.m.etiqueta_temporada;
    const el = [0, 1, 2, 3].filter(i => v[i] * 100 >= pct_minimo * total)
      .sort((x, y) => (v[y] - v[x]) || (x - y)).slice(0, max_temporadas);
    return el.length ? "Votado para " + el.map(i => this.m.temporadas_es[i]).join(" y ") : null;
  }

  ficha(f) { return this.catalogo.ficha(f); }

  resultado(f, coincidencias) {
    const fd = this.a.familia_dominante[f], nivel = this.a.nivel_popularidad[f];
    return {
      ...this.ficha(f),
      familia_dominante: fd === SIN_FAMILIA ? null : this.m.familias[fd],
      seccion: this.m.nivel_a_seccion[String(nivel)] ?? null,
      etiquetas: {
        marca_conocida: nivel === 0 && this.a.marca_conocida[f] ? this.m.etiqueta_marca_conocida : null,
        temporada: this.etiquetaTemporada(f),
      },
      coincidencias,
    };
  }
}
