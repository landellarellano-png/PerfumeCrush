// Motor mínimo en JavaScript que solo lee web/public/data/ (prototipo de la opción A).
// Replica la puntuación de src/perfumecrush/cuestionario.py. Funciona igual en el
// navegador (cambiando la carga de archivos por fetch). Desempate: por índice de fila.

const TIPOS = { float32: Float32Array, uint32: Uint32Array, uint16: Uint16Array, uint8: Uint8Array };

export class Motor {
  constructor(manifest, buffer) {
    this.m = manifest;
    this.a = {};
    for (const [k, v] of Object.entries(manifest.arrays)) {
      const T = TIPOS[v.dtype];
      this.a[k] = new T(buffer, v.offset, v.nbytes / T.BYTES_PER_ELEMENT);
    }
    this.n = manifest.n;
    this.d = manifest.d;
    this.famIdx = Object.fromEntries(manifest.familias.map((F, i) => [F, i]));
  }

  filaDensa(f) {
    const { ab_indptr, ab_indices, ab_data } = this.a;
    const v = new Float32Array(this.d);
    for (let j = ab_indptr[f]; j < ab_indptr[f + 1]; j++) v[ab_indices[j]] = ab_data[j];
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

  orden(score) {
    const idx = Array.from({ length: this.n }, (_, i) => i);
    idx.sort((x, y) => (score[y] - score[x]) || (x - y)); // desc, empates por índice
    return idx;
  }

  top(score, k) {
    const col = this.a.coleccion, maxc = this.m.max_por_coleccion;
    const conteo = new Map(), out = [];
    for (const f of this.orden(score)) {
      if (!Number.isFinite(score[f])) break;
      const c = col[f], n = conteo.get(c) ?? 0;
      if (n < maxc) { conteo.set(c, n + 1); out.push(f); if (out.length === k) break; }
    }
    return out;
  }

  parecidos(f, k = 10) {
    const s = this.similitud(this.filaDensa(f));
    s[f] = -Infinity;
    return this.orden(s).slice(0, k);
  }

  puntuar(resp) {
    const { a, m } = this, p = m.pesos, n = this.n;
    // Vector de usuario (en float32, como la referencia)
    const u = new Float32Array(this.d);
    const sumar = (vec, w) => { for (let j = 0; j < this.d; j++) u[j] += w * vec[j]; };
    if (resp.familias_gustan?.length) {
      const media = new Float32Array(this.d);
      for (const F of resp.familias_gustan) {
        const off = this.famIdx[F] * this.d;
        for (let j = 0; j < this.d; j++) media[j] += a.prototipos[off + j];
      }
      for (let j = 0; j < this.d; j++) media[j] /= resp.familias_gustan.length;
      sumar(media, p.w_fam);
    }
    if (resp.anclas?.length) {
      const media = new Float32Array(this.d);
      for (const f of resp.anclas) { const v = this.filaDensa(f); for (let j = 0; j < this.d; j++) media[j] += v[j]; }
      for (let j = 0; j < this.d; j++) media[j] /= resp.anclas.length;
      sumar(media, p.w_anc);
    }
    let norma = 0; for (let j = 0; j < this.d; j++) norma += u[j] * u[j];
    norma = Math.sqrt(norma);
    for (let j = 0; j < this.d; j++) u[j] /= norma;
    const sim = this.similitud(u);

    // Rechazo
    const cols = new Set((resp.familias_rechazo ?? []).flatMap(F => m.familia_columnas[this.famIdx[F]]));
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

    // Contexto
    const tIdx = (resp.temporadas ?? []).map(t => m.temporadas.indexOf(t));
    const mIdx = resp.momento ? m.momentos.indexOf(resp.momento) : -1;
    const obj = resp.intensidad ? m.objetivo_intensidad[resp.intensidad] : null;
    const nComp = (tIdx.length > 0) + (mIdx >= 0) + (obj !== null);

    const excluirCol = new Set((resp.anclas ?? []).map(f => a.coleccion[f]));
    const anclas = new Set(resp.anclas ?? []);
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
      if (anclas.has(i) || excluirCol.has(a.coleccion[i])) ok = false;
      score[i] = ok ? sim[i] + p.lambda_ctx * ctx - p.lambda_rej * rej[i] + p.lambda_q * a.calidad[i] : -Infinity;
    }
    return score;
  }

  recomendar(resp, k = 10) { return this.top(this.puntuar(resp), k); }

  secciones(resp, k = 5) {
    const score = this.puntuar(resp), { nivel_popularidad: niv, coleccion: col } = this.a;
    const maxc = this.m.max_por_coleccion, secc = Object.entries(this.m.secciones);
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
}
