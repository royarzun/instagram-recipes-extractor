import assert from "node:assert/strict";
import { test } from "node:test";
import { porPorcion, type Nutrientes } from "../src/comun/nutricion.ts";
import { normalizar } from "../src/servidor/extraer.ts";
import { estimarNutricion, sumar } from "../src/servidor/nutricion.ts";
import { ingrediente, proveedorFalso, recetaIA } from "./ayuda.ts";

const cien = (mas: Partial<Nutrientes> = {}): Nutrientes => ({ kcal: 0, proteinas: 0, carbohidratos: 0, azucares: 0, grasas: 0, saturadas: 0, fibra: 0, sodio: 0, ...mas });
const HUEVO = cien({ kcal: 143, proteinas: 12.6, carbohidratos: 0.7, azucares: 0.4, grasas: 9.5, saturadas: 3.1, sodio: 142 });
const ACEITE = cien({ kcal: 884, grasas: 100, saturadas: 14 });
const INGREDIENTES = [ingrediente("huevos", { cantidad: 4 }), ingrediente("aceite de oliva", { cantidad: null }), ingrediente("sal", { cantidad: null })];
const fila = (posicion: number, gramos: number | null, por_100_g = cien()) => ({ posicion, gramos, por_100_g });

test("suma cada ingrediente, y dice qué supuso y qué dejó fuera", () => {
  const n = sumar({ ingredientes: [fila(1, 10, ACEITE), fila(0, 200, HUEVO), fila(2, null)] }, INGREDIENTES)!;
  assert.equal(Math.round(n.total.kcal), 374);
  assert.equal(Math.round(n.total.grasas), 29);
  assert.deepEqual(n.supuestos, [{ nombre: "aceite de oliva", gramos: 10 }], "el huevo traía cantidad");
  assert.deepEqual(n.sinContar, ["sal"]);
});

test("no acepta respuestas a medias ni valores imposibles", () => {
  const con = (huevo: Nutrientes) => sumar({ ingredientes: [fila(0, 200, huevo), fila(1, 10, ACEITE), fila(2, null)] }, INGREDIENTES);
  assert.ok(con(HUEVO));
  assert.equal(sumar({ ingredientes: [fila(0, 200, HUEVO), fila(1, 10, ACEITE)] }, INGREDIENTES), null, "falta la sal");
  assert.equal(sumar({ ingredientes: [fila(0, 200, HUEVO), fila(0, 200, HUEVO), fila(1, 10, ACEITE), fila(2, null)] }, INGREDIENTES), null, "repite el huevo");
  assert.equal(con({ ...HUEVO, kcal: 1430 }), null);
  assert.equal(con({ ...HUEVO, proteinas: -1 }), null);
  assert.equal(con({ ...HUEVO, proteinas: 60, grasas: 60 }), null);
  assert.equal(con({ ...HUEVO, saturadas: 20 }), null, "más saturadas que grasas");
  assert.equal(sumar({ otra: 1 }, INGREDIENTES), null);
});

test("por porción va redondeado", () => {
  assert.deepEqual(porPorcion(cien({ kcal: 1234, proteinas: 50, sodio: 1499 }), 4), cien({ kcal: 310, proteinas: 13, sodio: 370 }));
});

test("reintenta una vez, y no inventa un resultado si nada se puede contar", async () => {
  const receta = normalizar(recetaIA({ ingredientes: INGREDIENTES }), []);
  const bien = { ingredientes: [fila(0, 200, HUEVO), fila(1, 10, ACEITE), fila(2, null)] };
  const a = proveedorFalso({ otra: 1 }, bien);
  assert.equal(Math.round((await estimarNutricion(a.proveedor, "m", receta)).total.kcal), 374);
  assert.equal(a.preguntas.length, 2);
  assert.match(a.preguntas[0]!.texto, /Para 2 porciones[^]*0\. 4 huevos\n1\. aceite de oliva\n2\. sal/);
  await assert.rejects(estimarNutricion(proveedorFalso({ otra: 1 }).proveedor, "m", receta), /no entregó valores/);
  await assert.rejects(estimarNutricion(proveedorFalso({ ingredientes: [fila(0, null), fila(1, null), fila(2, null)] }).proveedor, "m", receta), /cantidades suficientes/);
});
