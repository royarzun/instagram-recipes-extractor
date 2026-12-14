import assert from "node:assert/strict";
import { test } from "node:test";
import { cambiarCompra, claveDe, comprar, cuantoFalta, juntar, seCompra, textoLista, type Compra, type RecetaEnLista } from "../src/comun/compras.ts";
import { ingrediente } from "./ayuda.ts";

const compra = (mas: Partial<Compra> = {}): Compra => ({ enLista: true, porciones: null, marcas: {}, ...mas });
const enLista = (titulo: string, ingredientes: RecetaEnLista["ingredientes"], mas: Partial<RecetaEnLista> = {}): RecetaEnLista =>
  ({ id: 1, titulo, miniatura: null, base: 2, ingredientes, compra: compra(), ...mas });

test("reconoce el mismo ingrediente en plural, con tildes o mayúsculas, sin juntar los que son distintos", () => {
  for (const [a, b] of [["Huevos", "huevo"], ["tomates cherry", "Tomate cherry"], ["nueces", "nuez"], ["limones", "limón"], ["panes", "pan"], ["ajíes verdes", "aji verde"], ["champiñones", "champiñón"]] as const) assert.equal(claveDe(a), claveDe(b), a);
  for (const [a, b] of [["pimienta", "pimienta negra"], ["cilantro", "cilantro en polvo"], ["caldo", "caldo de pollo"], ["sal", "salsa"], ["pan", "panko"]] as const) assert.notEqual(claveDe(a), claveDe(b), a);
  assert.deepEqual(["agua", "Agua tibia", "agua muy fría", "agua de coco", "aguacate", "agua con gas"].map((nombre) => seCompra({ nombre })), [false, false, false, true, true, true]);
});

test("cuánto falta: lo que se usa en dos partes cuenta una vez, y el agua no cuenta", () => {
  const lista = [ingrediente("ajo", { grupo: "Adobo" }), ingrediente("ajo", { grupo: "Salsa" }), ingrediente("pollo"), ingrediente("agua")];
  assert.deepEqual(cuantoFalta(lista, {}), { faltan: 2, total: 2 });
  assert.deepEqual(cuantoFalta(lista, { [claveDe("ajo")]: "tengo", "ya no está": "tengo" }), { faltan: 1, total: 2 });
});

test("juntar: suma lo repetido, ajusta las porciones y deja fuera lo que ya se tiene", () => {
  const lineas = juntar([
    enLista("Sopa", [ingrediente("tomates", { cantidad: 800, unidad: "g", nota: "maduros" }), ingrediente("ajo", { unidad: "cabeza", estimado: true }), ingrediente("aceite", { cantidad: 2, unidad: "cucharada" }), ingrediente("sal", { cantidad: null }), ingrediente("agua")],
      { compra: compra({ porciones: 4 }) }),
    enLista("Guiso", [ingrediente("tomate", { cantidad: 0.5, unidad: "kg" }), ingrediente("ajo", { cantidad: 3, unidad: "dientes" }), ingrediente("aceite", { cantidad: null, nota: "un chorro" }), ingrediente("pollo")],
      { id: 2, compra: compra({ marcas: { [claveDe("pollo")]: "tengo" } }) }),
  ]);
  assert.deepEqual(lineas.map((l) => [l.nombre, l.cantidad, l.estimado, l.notas, l.recetas]), [
    ["tomates", "2,1 kg", false, ["maduros"], ["Sopa", "Guiso"]],
    ["ajo", "2 cabezas + 3 dientes", true, [], ["Sopa", "Guiso"]],
    ["aceite", "4 cucharadas y algo más", false, ["un chorro"], ["Sopa", "Guiso"]],
    ["sal", "", false, [], ["Sopa"]],
  ]);
  assert.equal(textoLista(lineas), "- tomates: 2,1 kg\n- ajo: 2 cabezas + 3 dientes\n- aceite: 4 cucharadas y algo más\n- sal");
});

test("comprar marca todas las recetas que lo necesitan; si después se suma otra, se pide solo lo suyo", () => {
  const ajo = claveDe("ajo"), una = enLista("Sopa", [ingrediente("ajo", { cantidad: 2 })]), otra = enLista("Guiso", [ingrediente("ajo", { cantidad: 3 })], { id: 2 });
  const enCasa = enLista("Pan", [ingrediente("ajo", { cantidad: 5 })], { id: 3, compra: compra({ marcas: { [ajo]: "tengo" } }) });
  const compradas = comprar([una, otra, enCasa], ajo, true);
  assert.deepEqual(compradas.map((r) => r.compra.marcas[ajo]), ["comprado", "comprado", "tengo"]);
  assert.deepEqual(juntar(compradas).map((l) => [l.cantidad, l.comprado]), [["5", true]], "lo comprado queda a la vista, tachado");
  assert.deepEqual(juntar([compradas[0]!, otra]).map((l) => [l.cantidad, l.comprado, l.recetas]), [["3", false, ["Guiso"]]]);
  assert.deepEqual(comprar(compradas, ajo, false).map((r) => r.compra.marcas[ajo]), [undefined, undefined, "tengo"], "desmarcar no toca lo que había en casa");
});

test("al salir de la lista, lo comprado pasa a ser algo que se tiene", () => {
  const c = cambiarCompra(compra({ porciones: 4, marcas: { ajo: "comprado", sal: "tengo" } }), { enLista: false });
  assert.deepEqual(c, { enLista: false, porciones: 4, marcas: { ajo: "tengo", sal: "tengo" } });
  assert.deepEqual(cambiarCompra(c, { marcas: { sal: null, pan: "tengo" } }).marcas, { ajo: "tengo", pan: "tengo" });
});
