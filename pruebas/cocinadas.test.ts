import assert from "node:assert/strict";
import { test } from "node:test";
import { DatosCocinada, diaLocal, porDia, resumenCocinadas, textoFecha, tituloFecha } from "../src/comun/cocinadas.ts";

test("el día es el de la persona, aunque en UTC ya sea mañana", () => {
  const antes = process.env.TZ;
  process.env.TZ = "America/Santiago";
  try { assert.equal(diaLocal(new Date("2026-12-15T01:30:00Z")), "2026-12-14"); } finally { if (antes === undefined) delete process.env.TZ; else process.env.TZ = antes; }
});

test("las fechas se dicen como se hablan", () => {
  assert.equal(textoFecha("2026-01-01", "2026-01-01"), "hoy");
  assert.equal(textoFecha("2025-12-31", "2026-01-01"), "ayer");
  assert.equal(textoFecha("2026-03-03", "2026-12-14"), "el 3 de marzo");
  assert.equal(textoFecha("2025-03-03", "2026-12-14"), "el 3 de marzo de 2025");
});

test("el historial junta lo del mismo día, en el orden en que llega", () => {
  const veces = [{ id: 3, fecha: "2026-12-14" }, { id: 1, fecha: "2026-12-14" }, { id: 2, fecha: "2026-03-03" }];
  assert.deepEqual(porDia(veces).map((d) => [tituloFecha(d.fecha, "2026-12-14"), d.veces.map((v) => v.id)]), [["Hoy", [3, 1]], ["3 de marzo", [2]]]);
  assert.deepEqual(porDia([]), []);
});

test("el resumen dice cuántas veces y cuándo fue la última", () => {
  const hoy = "2026-12-14";
  assert.equal(resumenCocinadas([], hoy), null);
  assert.equal(resumenCocinadas([{ fecha: "2026-12-13" }], hoy), "Cocinada ayer");
  assert.equal(resumenCocinadas([{ fecha: "2026-12-14" }, { fecha: "2026-03-03" }], hoy), "Cocinada 2 veces, la última hoy");
});

test("solo se aceptan días que existen y que ya empezaron en algún lugar del mundo", () => {
  const vale = (fecha: string) => DatosCocinada.safeParse({ fecha, porciones: null, nota: null }).success;
  const enDias = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  assert.ok(vale(diaLocal()) && vale("2024-02-29"));
  for (const mala of ["2026-02-30", "2026-13-01", "14-12-2026", "", enDias(2)]) assert.equal(vale(mala), false, mala);
});

test("una nota en blanco es lo mismo que no poner nota", () => {
  assert.equal(DatosCocinada.parse({ fecha: "2026-12-14", porciones: 2, nota: "   " }).nota, null);
  assert.equal(DatosCocinada.parse({ fecha: "2026-12-14", porciones: 2, nota: " menos sal " }).nota, "menos sal");
});
