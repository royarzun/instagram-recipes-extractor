import assert from "node:assert/strict";
import { test } from "node:test";
import { reloj, textoDuracion, tiemposEn } from "../src/comun/tiempos.ts";

const segundos = (t: string) => tiemposEn(t).map((x) => x.segundos);

test("encuentra los tiempos de un paso, en cifras o en palabras", () => {
  assert.deepEqual(segundos("Hornea 20 minutos a 180 °C"), [1200]);
  assert.deepEqual(segundos("Cocina por 5 min y luego 30 seg más"), [300, 30]);
  assert.deepEqual(segundos("Deja reposar una hora"), [3600]);
  assert.deepEqual(segundos("Hierve dos minutos"), [120]);
  assert.deepEqual(segundos("Refrigera 12 horas o toda la noche"), [43200]);
  assert.deepEqual(segundos("Cocina 1,5 h"), [5400]);
});

test("une horas y minutos, y entiende la media hora", () => {
  assert.deepEqual(segundos("Hornea 1 hora y media"), [5400]);
  assert.deepEqual(segundos("Hornea 1 hora y 20 minutos"), [4800]);
  assert.deepEqual(segundos("Deja leudar media hora"), [1800]);
});

test("en un rango toma el menor, que es cuando conviene mirar", () => {
  assert.deepEqual(segundos("Hornea 10 a 15 minutos"), [600]);
  assert.deepEqual(segundos("Saltea 3-4 min"), [180]);
});

test("no confunde ingredientes ni temperaturas con tiempos", () => {
  assert.deepEqual(segundos("Agrega 2 huevos y 3 sobres de gelatina"), []);
  assert.deepEqual(segundos("Precalienta el horno a 180 grados"), []);
  assert.deepEqual(segundos("Usa 200 ml de leche"), []);
  assert.deepEqual(segundos("Revuelve 20 min. Luego otros 20 min"), [1200]);
});

test("muestra duraciones y cuentas regresivas legibles", () => {
  assert.equal(textoDuracion(1200), "20 min");
  assert.equal(textoDuracion(5400), "1 h 30 min");
  assert.equal(textoDuracion(45), "45 s");
  assert.equal(reloj(1122), "18:42");
  assert.equal(reloj(3909), "1:05:09");
  assert.equal(reloj(-3), "0:00");
});
