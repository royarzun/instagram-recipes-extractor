import assert from "node:assert/strict";
import { test } from "node:test";
import { leerRutaReceta, rutaCocinar } from "../src/comun/rutaCocinar.ts";

test("la ruta de cocinar lleva solo lo que cambió", () => {
  assert.equal(rutaCocinar("11", null), "/receta/11/cocinar");
  assert.equal(rutaCocinar("11", 4), "/receta/11/cocinar/4");
  assert.equal(rutaCocinar("11", null, 7), "/receta/11/cocinar/paso/7");
  assert.equal(rutaCocinar("11", 2.5, 7), "/receta/11/cocinar/2.5/paso/7");
});

test("lee de vuelta las porciones y el paso", () => {
  for (const porciones of [null, 4, 2.5]) for (const paso of [1, 7])
    assert.deepEqual(leerRutaReceta(rutaCocinar("11", porciones, paso)), { id: "11", cocinando: true, porciones, paso });
  assert.deepEqual(leerRutaReceta("/receta/11"), { id: "11", cocinando: false, porciones: null, paso: 1 });
  assert.equal(leerRutaReceta("/receta/11/cocinar/paso/0")?.paso, 1);
});

test("otras rutas no son de receta", () => {
  for (const r of ["/", "/agregar", "/tablero/3", "/receta/x", "/receta/11/otra", "/receta/11/paso/3"]) assert.equal(leerRutaReceta(r), null);
});
