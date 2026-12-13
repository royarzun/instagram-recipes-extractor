import assert from "node:assert/strict";
import { test } from "node:test";
import { agrupar, formatoCantidad, textoCantidad } from "../src/comun/porciones.ts";
import { codigosEn } from "../src/servidor/instagram.ts";
import { ingrediente } from "./ayuda.ts";

test("las cantidades se redondean a medidas de cocina", () => {
  for (const [n, unidad, esperado] of [
    [7 / 6, "cucharadita", "1 ¼"], [0.5, "cucharadita", "½"], [1 / 3, "taza", "⅓"], [2.95, "cucharada", "3"], [0.1, "cucharadita", "⅛"],
    [933.33, "g", "935"], [93.3, "ml", "93"], [0.2, "g", "0,5"], [1.234, "kg", "1,25"], [4, null, "4"], [11.6, null, "12"],
  ] as const) assert.equal(formatoCantidad(n, unidad), esperado, `${n} ${unidad}`);
});

test("el texto de la cantidad omite 'unidad' y escala", () => {
  assert.equal(textoCantidad({ cantidad: 2, unidad: "unidades" }, 2), "4");
  assert.equal(textoCantidad({ cantidad: 100, unidad: "g" }, 0.5), "50 g");
  assert.equal(textoCantidad({ cantidad: null, unidad: null }), "");
  assert.equal(textoCantidad({ cantidad: 4, unidad: "diente" }), "4 dientes");
  assert.equal(textoCantidad({ cantidad: 1, unidad: "cucharada" }), "1 cucharada");
  assert.equal(textoCantidad({ cantidad: 1500, unidad: "g" }, 2), "3 kg");
});

test("los ingredientes se agrupan en el orden en que aparecen, aunque vengan intercalados", () => {
  const g = agrupar([ingrediente("harina", { grupo: "Masa" }), ingrediente("manzana", { grupo: "Relleno" }), ingrediente("mantequilla", { grupo: "Masa" }), ingrediente("sal", { grupo: " " })]);
  assert.deepEqual(g.map((x) => [x.grupo, x.items.map((i) => i.nombre)]), [["Masa", ["harina", "mantequilla"]], ["Relleno", ["manzana"]], [null, ["sal"]]]);
});

test("encuentra los enlaces de Instagram dentro de cualquier texto, sin repetir", () => {
  assert.deepEqual(codigosEn(`mira https://www.instagram.com/p/CpFrFVuJ2K2/?img_index=1 y instagram.com/reel/Abc_12-3/
    https://www.instagram.com/alguien/reels/XYZ12345?igsh=a https://instagram.com/p/CpFrFVuJ2K2`), ["CpFrFVuJ2K2", "Abc_12-3", "XYZ12345"]);
  assert.deepEqual(codigosEn("https://www.instagram.com/alguien/ https://ejemplo.com/p/CpFrFVuJ2K2"), []);
});
