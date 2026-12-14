import assert from "node:assert/strict";
import { test } from "node:test";
import { pasosDe, vigente, type Temporizador } from "../src/comun/progreso.ts";

const H = 3600_000, AHORA = 1_800_000_000_000;
const reloj = (paso: number, fin: number): Temporizador => ({ id: fin + paso, paso, segundos: 300, fin });

test("lo guardado vence a las 12 horas", () => {
  assert.deepEqual(vigente({ paso: 7, porciones: 4, relojes: [], cuando: AHORA - 11 * H }, AHORA), { paso: 7, porciones: 4, relojes: [] });
  assert.equal(vigente({ paso: 7, porciones: 4, relojes: [], cuando: AHORA - 13 * H }, AHORA), null);
});

test("un temporizador largo mantiene vigente lo guardado, y uno viejo se descarta", () => {
  const largo = reloj(2, AHORA + H), viejo = reloj(1, AHORA - 13 * H);
  assert.deepEqual(vigente({ paso: 3, porciones: null, relojes: [viejo, largo], cuando: AHORA - 20 * H }, AHORA)?.relojes, [largo]);
});

test("entiende lo guardado antes de que hubiera temporizadores, y descarta lo que no sirve", () => {
  assert.deepEqual(vigente({ paso: 2, porciones: null, cuando: AHORA }, AHORA), { paso: 2, porciones: null, relojes: [] });
  for (const malo of [null, {}, { paso: 3 }]) assert.equal(vigente(malo, AHORA), null);
});

test("nombra los pasos de varios temporizadores en orden y sin repetir", () => {
  assert.deepEqual(pasosDe([reloj(6, 1), reloj(4, 2)]), { texto: "5 y 7", varios: true });
  assert.deepEqual(pasosDe([reloj(8, 1), reloj(4, 2), reloj(6, 3)]), { texto: "5, 7 y 9", varios: true });
  assert.deepEqual(pasosDe([reloj(12, 1), reloj(12, 2)]), { texto: "13", varios: false });
});
