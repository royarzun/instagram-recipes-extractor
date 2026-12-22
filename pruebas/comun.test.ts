import assert from "node:assert/strict";
import { test } from "node:test";
import { agrupar, formatoCantidad, textoCantidad } from "../src/comun/porciones.ts";
import { nombreFoto, portadaDe } from "../src/comun/foto.ts";
import type { Resumen } from "../src/comun/receta.ts";
import { enInicio, tablerosDe } from "../src/comun/tableros.ts";
import { acomodar, columnasPara, formatoDe, FORMATOS } from "../src/comun/mosaico.ts";
import { fuenteDe, fuentesEn } from "../src/comun/fuentes.ts";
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
  assert.deepEqual(fuentesEn(`mira https://www.instagram.com/p/Inventado01/?img_index=1 y instagram.com/reel/Abc_12-3/
    https://www.instagram.com/alguien/reels/XYZ12345?igsh=a https://instagram.com/p/Inventado01`).map((f) => [f.red, f.codigo, f.url]), [
    ["instagram", "Inventado01", "https://www.instagram.com/p/Inventado01/"],
    ["instagram", "Abc_12-3", "https://www.instagram.com/p/Abc_12-3/"],
    ["instagram", "XYZ12345", "https://www.instagram.com/p/XYZ12345/"],
  ]);
  assert.deepEqual(fuentesEn("https://www.instagram.com/alguien/ y nada más"), [], "un perfil no es un post");
});

test("reconoce TikTok y YouTube, con o sin https, y deja el enlace limpio", () => {
  const f = fuentesEn(`https://www.tiktok.com/@cocina.demo/video/7234567890123456789?is_from_webapp=1 https://vm.tiktok.com/ZMabc123/
    tiktok.com/t/ZTdef456/ https://youtu.be/AbCdEfGhIjK?si=x https://www.youtube.com/watch?v=AbCdEfGhIjK&t=30s
    m.youtube.com/shorts/ZyXwVuTsRqP https://www.youtube.com/@canal https://www.tiktok.com/@cocina.demo`);
  assert.deepEqual(f.map((x) => [x.red, x.codigo, x.url]), [
    ["tiktok", "tt-7234567890123456789", "https://www.tiktok.com/@cocina.demo/video/7234567890123456789"],
    ["tiktok", "tt-ZMabc123", "https://vm.tiktok.com/ZMabc123/"],
    ["tiktok", "tt-ZTdef456", "https://tiktok.com/t/ZTdef456/"],
    ["youtube", "yt-AbCdEfGhIjK", "https://www.youtube.com/watch?v=AbCdEfGhIjK"],
    ["youtube", "yt-ZyXwVuTsRqP", "https://www.youtube.com/shorts/ZyXwVuTsRqP"],
  ]);
});

test("un enlace de otro sitio se acepta con un código estable, pero no una dirección de la red de la casa", () => {
  const [a] = fuentesEn("receta en https://cocinademo.cl/videos/shakshuka#comentarios.");
  assert.equal(a!.red, "otro");
  assert.equal(a!.url, "https://cocinademo.cl/videos/shakshuka");
  assert.match(a!.codigo, /^web-[0-9a-f]{14}$/);
  assert.equal(fuentesEn("https://cocinademo.cl/videos/shakshuka")[0]!.codigo, a!.codigo);
  assert.notEqual(fuentesEn("https://cocinademo.cl/videos/otra")[0]!.codigo, a!.codigo);
  assert.deepEqual(fuentesEn("http://192.168.1.10/x http://localhost:3000/a http://nas.local/v ftp://ejemplo.com/a ejemplo.com/a"), []);
  assert.equal(fuenteDe("https://www.instagram.com/p/Inventado01/")!.red, "instagram");
  assert.equal(fuenteDe(null), null);
});

test("la foto es la elegida; si no, el final del último paso con clip", () => {
  const paso = (clip: { video: number; inicio: number; fin: number } | null) => ({ texto: "", estimado: false, ingredientes: [], clip });
  const pasos = [paso({ video: 1, inicio: 1, fin: 3 }), paso({ video: 2, inicio: 4, fin: 6.5 }), paso(null)];
  assert.deepEqual(portadaDe({ pasos }), { video: 2, segundo: 6.3 });
  assert.deepEqual(portadaDe({ pasos, portada: { video: 1, segundo: 2 } }), { video: 1, segundo: 2 });
  assert.equal(portadaDe({ pasos: [paso(null)] }), null);
  assert.equal(nombreFoto({ video: 2, segundo: 6.3 }), "02-63.jpg");
});

const resumen = (id: number, mas: Partial<Resumen> = {}): Resumen => ({
  id, codigo: `C${id}`, titulo: `Receta ${id}`, clase: "receta", tipo_plato: "plato principal", ingrediente_principal: "pollo", dieta: [],
  minutos: 30, miniatura: `/archivos/C${id}/01.jpg`, autor: null, busqueda: "", tableros: [], creado: "2026-01-01 12:00:00", cocinada: null, ...mas,
});
const AHORA = new Date("2026-12-13T12:00:00Z");

test("tableros automáticos: cada regla, y vacíos fuera", () => {
  const recetas = [
    resumen(1, { tipo_plato: "postre", minutos: 15, creado: "2026-12-10 08:00:00" }),
    resumen(2, { tipo_plato: "postre", minutos: 20 }),
    resumen(3, { minutos: null, clase: "incompleta" }),
    resumen(4, { clase: "no_receta", tipo_plato: "otro", minutos: 5, creado: "2026-12-12 08:00:00" }),
    resumen(5, { creado: "2026-11-29 11:59:00" }),
  ];
  const t = tablerosDe(recetas, [], AHORA);
  const ids = (clave: string) => t.find((x) => x.clave === clave)?.recetas.map((r) => r.id);
  assert.deepEqual(t.map((x) => x.clave), ["auto:recientes", "auto:rapidas", "auto:tipo:plato principal", "auto:tipo:postre", "auto:revisar"]);
  assert.deepEqual(ids("auto:recientes"), [1], "14 días exactos; las que no son receta no cuentan");
  assert.deepEqual(ids("auto:rapidas"), [1, 2]);
  assert.deepEqual(ids("auto:tipo:postre"), [1, 2]);
  assert.equal(t.find((x) => x.clave === "auto:tipo:postre")!.nombre, "Postre");
  assert.equal(ids("auto:tipo:otro"), undefined, "un tipo que solo tiene no-recetas no aparece");
  assert.deepEqual(ids("auto:revisar"), [3, 4]);
  assert.equal(t.find((x) => x.clave === "auto:sin-tablero"), undefined, "sin tableros propios no hay «Sin tablero»");
  assert.ok(t.every((x) => x.automatico));
});

test("«Cocinadas» empieza por la última, y «Por probar» aparece desde que se marca la primera", () => {
  const ids = (recetas: Resumen[], clave: string) => tablerosDe(recetas, [], AHORA).find((x) => x.clave === clave)?.recetas.map((r) => r.id);
  const nuevas = [resumen(1), resumen(2, { clase: "incompleta" }), resumen(3, { clase: "no_receta" })];
  assert.equal(ids(nuevas, "auto:cocinadas"), undefined);
  assert.equal(ids(nuevas, "auto:por-probar"), undefined, "sin nada cocinado sería lo mismo que Inicio");
  const recetas = [...nuevas, resumen(4, { cocinada: "2026-11-30" }), resumen(5, { cocinada: "2026-12-12", clase: "incompleta" }), resumen(6, { cocinada: "2025-12-31", clase: "no_receta" }), resumen(7, { cocinada: "2026-11-30" })];
  assert.deepEqual(ids(recetas, "auto:cocinadas"), [5, 4, 7, 6], "con la misma fecha, primero la más nueva; cuenta lo marcado aunque no sea receta");
  assert.deepEqual(ids(recetas, "auto:por-probar"), [1], "ni las incompletas ni lo que no es receta");
  assert.equal(ids(recetas.filter((r) => r.cocinada), "auto:por-probar"), undefined, "con todo cocinado no queda nada por probar");
  assert.deepEqual(recetas.map((r) => r.id), [1, 2, 3, 4, 5, 6, 7], "no reordena la lista que recibe");
});

test("tableros propios: van primero, aunque estén vacíos, y activan «Sin tablero»", () => {
  const recetas = [resumen(1, { tableros: [7], miniatura: null }), resumen(2, { tableros: [7] }), resumen(3)];
  const t = tablerosDe(recetas, [{ id: 8, nombre: "Vacío", creado: "" }, { id: 7, nombre: "Fiesta", creado: "" }], AHORA);
  assert.deepEqual(t.slice(0, 2).map((x) => [x.clave, x.nombre, x.automatico]), [["8", "Vacío", false], ["7", "Fiesta", false]]);
  assert.deepEqual(t[1]!.recetas.map((r) => r.id), [1, 2]);
  assert.equal(t[1]!.portada, "/archivos/C2/01.jpg", "la portada es la receta más reciente que tiene foto");
  assert.equal(t[0]!.portada, null);
  assert.deepEqual(t.find((x) => x.clave === "auto:sin-tablero")!.recetas.map((r) => r.id), [3]);
});

test("el inicio deja fuera lo que no es receta", () => {
  assert.deepEqual(enInicio([resumen(1), resumen(2, { clase: "no_receta" }), resumen(3, { clase: "incompleta" })]).map((r) => r.id), [1, 3]);
});

test("cada post tiene siempre el mismo formato, y aparecen todos", () => {
  assert.equal(formatoDe("Inventado01"), formatoDe("Inventado01"));
  const vistos = new Set(Array.from({ length: 200 }, (_, i) => formatoDe(`post${i}`)));
  assert.deepEqual([...vistos].sort(), [...FORMATOS].sort());
});

test("las columnas dependen del ancho, con un mínimo de dos", () => {
  assert.deepEqual([150, 390, 599, 600, 1000, 1280].map(columnasPara), [2, 2, 2, 3, 5, 6]);
});

test("el mosaico pone cada tarjeta en la columna más corta, con empate a la izquierda", () => {
  // 412 px y 12 de espacio: dos columnas de 200. Cuadrada: (200 + 44 + 12) / 8 = 32 filas. 2/3: (300 + 56) / 8 = 44,5 → 45.
  const { columnas, ubicaciones } = acomodar([2 / 3, 1, 1, 1], 412);
  assert.equal(columnas, 2);
  assert.deepEqual(ubicaciones, [
    { columna: 1, fila: 1, filas: 45 },
    { columna: 2, fila: 1, filas: 32 },
    { columna: 2, fila: 33, filas: 32 },
    { columna: 1, fila: 46, filas: 32 },
  ]);
  assert.deepEqual(acomodar([1, 1], 412).ubicaciones.map((u) => u.columna), [1, 2]);
  assert.equal(acomodar([1], 412, { titulo: 64 }).ubicaciones[0]!.filas, 35, "un título más alto pide más filas");
});
