// Tests del cuestionario (sin DOM): datos del formulario, validación, "porqué" y textos.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Motor } from "../src/motor.js";
import { etiquetas } from "../src/formato.js";
import {
  AVISO_SIN_ANCLA, FAMILIAS, GENEROS, INTENSIDADES, MOMENTOS, SECCIONES, TEMPORADAS,
  armarRespuestas, frasesPorqueCuestionario, validar,
} from "../src/preguntas.js";

const leer = (r) => readFileSync(new URL(r, import.meta.url));
const bin = leer("../public/data/modelo.bin");
const motor = new Motor(JSON.parse(leer("../public/data/manifest.json")),
  bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength),
  JSON.parse(leer("../public/data/catalogo.json")));

const vacio = { anclas: [], genero: "", gustan: [], rechazo: [], temporadas: [], momento: "", intensidad: "" };

test("las familias del formulario son las del modelo, en el mismo orden", () => {
  assert.deepEqual(FAMILIAS.map((f) => f.id), motor.familias);
});

test("las opciones del formulario son valores que acepta el motor", () => {
  const m = JSON.parse(leer("../public/data/manifest.json"));
  assert.deepEqual(TEMPORADAS.map((t) => t.id).sort(), [...m.temporadas].sort());
  assert.deepEqual(GENEROS.map((g) => g.id).sort(), ["femenino", "indiferente", "masculino"]);
  assert.deepEqual(MOMENTOS.map((x) => x.id).filter(Boolean).sort(), [...m.momentos].sort());
  assert.deepEqual(INTENSIDADES.map((x) => x.id).filter(Boolean).sort(), Object.keys(m.objetivo_intensidad).sort());
  const secciones = motor.cuestionario(armarRespuestas({ ...vacio, gustan: ["cítrica"] })).secciones;
  assert.deepEqual(SECCIONES.map((s) => s.id).sort(), Object.keys(secciones).sort());
});

test("validar: hace falta una familia o un ancla; límites y familias excluyentes", () => {
  assert.equal(validar(vacio).length, 1);
  assert.deepEqual(validar({ ...vacio, gustan: ["cítrica"] }), []);
  assert.deepEqual(validar({ ...vacio, anclas: [{ id: 1 }] }), []);
  assert.equal(validar({ ...vacio, gustan: ["cítrica", "floral", "frutal", "amaderada"] }).length, 1);
  assert.equal(validar({ ...vacio, gustan: ["cítrica"], rechazo: ["cítrica"] }).length, 1);
});

test("armarRespuestas: '' = sin preferencia, anclas por id; el motor las acepta", () => {
  const sauvage = motor.buscar("dior sauvage", 1)[0];
  const r = armarRespuestas({ ...vacio, anclas: [sauvage], gustan: ["amaderada"], temporadas: ["winter"] });
  assert.deepEqual(r, { genero: "indiferente", familias_gustan: ["amaderada"], familias_rechazo: [],
    temporadas: ["winter"], momento: null, intensidad: null, anclas: [sauvage.id] });
  const res = motor.cuestionario(r);
  assert.equal(res.sin_ancla, false);
  assert.ok(res.resultados.every((x) => x.id !== sauvage.id));
});

test("frasesPorqueCuestionario: sin cifras; nombra el ancla si es una sola", () => {
  const c = { acordes: { compartidos: ["vainilla", "ámbar", "dulce"], n_compartidos: 3, total_referencia: 15 },
              notas: { compartidos: ["Bergamot", "Pepper"], n_compartidos: 2, total_referencia: 12 } };
  assert.deepEqual(frasesPorqueCuestionario(c, [{ nombre: "Sauvage" }]), [
    "Tiene acordes que buscas: vainilla, ámbar y dulce",
    "Comparte notas con Sauvage: bergamota y pimienta",
  ]);
  assert.equal(frasesPorqueCuestionario(c, [{ nombre: "A" }, { nombre: "B" }])[1],
    "Comparte notas con tus perfumes: bergamota y pimienta");
  assert.deepEqual(frasesPorqueCuestionario(null), []);
});

test("10 perfiles de ejemplo: resultados coherentes y textos sin '%' ni cifras de acierto", () => {
  const id = (q) => motor.buscar(q, 1)[0];
  const perfiles = [
    { gustan: ["dulce / gourmand"], genero: "femenino" },
    { gustan: ["cítrica", "fresca / acuática"], temporadas: ["summer"], momento: "day" },
    { gustan: ["amaderada", "cuero / ahumada"], genero: "masculino", intensidad: "intensa" },
    { gustan: ["floral", "floral blanca"], rechazo: ["dulce / gourmand"] },
    { gustan: ["verde / herbal"], rechazo: ["almizclada / polvosa", "especiada"], intensidad: "suave" },
    { anclas: [id("dior sauvage")] },
    { anclas: [id("lancome la vie est belle")], rechazo: ["frutal"], temporadas: ["winter", "autumn"] },
    { anclas: [id("baccarat rouge 540"), id("mugler alien")], momento: "night" },
    { anclas: [id("chanel no 5")], gustan: ["almizclada / polvosa"], genero: "femenino" },
    { gustan: ["ámbar / oriental", "especiada", "dulce / gourmand"], temporadas: ["winter"], intensidad: "intensa" },
  ];
  for (const p of perfiles) {
    const f = { ...vacio, ...p };
    assert.ok(f.anclas.every(Boolean), "ancla no encontrada en el catálogo");
    assert.deepEqual(validar(f), []);
    const res = motor.cuestionario(armarRespuestas(f));
    assert.equal(res.sin_ancla, f.anclas.length === 0);
    const todos = [...res.secciones["Populares"], ...res.secciones["Fuera del radar"]];
    assert.ok(todos.length >= 8, `pocas sugerencias: ${todos.length}`);
    const ids = new Set(f.anclas.map((a) => a.id));
    assert.ok(todos.every((r) => !ids.has(r.id)), "un ancla aparece en sus propias sugerencias");
    for (const r of todos) {
      const textos = [...frasesPorqueCuestionario(r.coincidencias, f.anclas),
                      ...etiquetas(r, { conSeccion: false }).map((e) => e.texto)];
      for (const t of textos) assert.ok(!/%|\bmatch\b|compatib/i.test(t), t);
    }
  }
  assert.ok(!AVISO_SIN_ANCLA.includes("%"));
});
