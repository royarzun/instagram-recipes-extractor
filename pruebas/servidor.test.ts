import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import { after, test } from "node:test";
import { diaLocal, type VezCocinada } from "../src/comun/cocinadas.ts";
import { claveDe, type RecetaEnLista } from "../src/comun/compras.ts";
import type { Nutricion } from "../src/comun/nutricion.ts";
import type { RecetaGuardada } from "../src/comun/receta.ts";
import { Almacen, NombreRepetido } from "../src/servidor/almacen.ts";
import { Cola, type Herramientas } from "../src/servidor/cola.ts";
import { extraerRecetas, normalizar } from "../src/servidor/extraer.ts";
import type { Proveedor } from "../src/servidor/llm/proveedor.ts";
import { crearRutas } from "../src/servidor/rutas.ts";
import { ingrediente, paso, proveedorFalso, recetaIA } from "./ayuda.ts";

const tmp = mkdtempSync(path.join(os.tmpdir(), "prueba-"));
after(() => rmSync(tmp, { recursive: true, force: true }));

const NUTRICION: Nutricion = { total: { kcal: 1000, proteinas: 60, carbohidratos: 80, azucares: 10, grasas: 40, saturadas: 12, fibra: 9, sodio: 1500 }, supuestos: [], sinContar: ["sal"] };

function montar(proveedor: Proveedor, h: Partial<Herramientas> = {}) {
  const almacen = new Almacen(":memory:");
  const cola = new Cola(almacen, tmp, () => ({ proveedor, modelo: "m" }), {
    pausaMs: 0,
    leerPost: async () => ({ autor: "cocina", texto: "Tortilla: 2 huevos", tieneVideo: true }),
    descargarVideos: async () => ["01.mp4"],
    crearMiniatura: async () => {},
    transcribir: async () => "[0.0s] hola",
    estimarNutricion: async () => NUTRICION,
    capturar: async () => ({ fps: 2, total: 20, hojas: [Buffer.from("jpg")] }),
    ...h,
  });
  const app = crearRutas({ almacen, cola, proveedores: [proveedor], videos: tmp, web: tmp });
  const pedir = (ruta: string, method = "GET", cuerpo?: unknown, headers: Record<string, string> = {}) =>
    app.request("http://localhost" + ruta, { method, headers: { host: "localhost", "content-type": "application/json", ...headers }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  return { almacen, cola, app, pedir };
}
const AAA = "AAAAA", BBB = "BBBBB";

test("una receta con casi todo inventado queda incompleta, y se descartan referencias que no existen", () => {
  const r = normalizar(recetaIA({ ingredientes: [ingrediente("a", { estimado: true }), ingrediente("b", { estimado: true }), ingrediente("c")], pasos: [paso("x", { ingredientes: [0, 0, 7, -1, 1.5] })] }), []);
  assert.equal(r.clase, "incompleta");
  assert.match(r.falta!, /2 de 3/);
  assert.deepEqual(r.pasos[0]!.ingredientes, [0]);
});

test("si el LLM no respeta el formato se reintenta una vez", async () => {
  const bien = proveedorFalso({ recetas: [{ titulo: "a medias" }] }, { recetas: [recetaIA()] });
  assert.equal((await extraerRecetas(bien.proveedor, "m", { texto: "x", transcripcion: "", capturas: [] }))[0]!.titulo, "Tortilla");
  const mal = proveedorFalso({ otra: 1 });
  await assert.rejects(extraerRecetas(mal.proveedor, "m", { texto: "x", transcripcion: "", capturas: [] }), /formato de receta/);
  assert.equal(mal.preguntas.length, 2);
});

test("con video: un post puede dar varias recetas, con sus clips", async () => {
  const { proveedor, preguntas } = proveedorFalso({ recetas: [recetaIA({ pasos: [paso("Batir", { video: 1, desde: 2, hasta: 4 })] }), recetaIA({ titulo: "Sopa" })] });
  const { almacen, cola } = montar(proveedor);
  almacen.agregarPost({ codigo: AAA, url: null, conVideo: true });
  await cola.avisar();
  assert.equal(almacen.post(AAA)!.estado, "listo");
  assert.deepEqual(almacen.resumenes().map((r) => r.titulo), ["Tortilla", "Sopa"]);
  assert.equal(almacen.receta(1)!.datos.pasos[0]!.clip!.video, 1);
  assert.equal(preguntas[0]!.imagenes.length, 1);
  assert.match(preguntas[0]!.texto, /\[0\.0s\] hola/);
});

test("sin pedir video: no se descarga si el texto alcanza, y se usa si faltan los pasos", async () => {
  let descargas = 0;
  const descargarVideos = async () => { descargas++; return ["01.mp4"]; };
  const completa = montar(proveedorFalso({ recetas: [recetaIA()] }).proveedor, { descargarVideos });
  completa.almacen.agregarPost({ codigo: AAA, url: null, conVideo: false });
  await completa.cola.avisar();
  assert.equal(descargas, 0);

  const { proveedor, preguntas } = proveedorFalso({ recetas: [recetaIA({ clase: "incompleta", falta: "pasos", pasos: [] })] }, { recetas: [recetaIA()] });
  const sinPasos = montar(proveedor, { descargarVideos });
  sinPasos.almacen.agregarPost({ codigo: AAA, url: null, conVideo: false });
  await sinPasos.cola.avisar();
  assert.equal(descargas, 1);
  assert.deepEqual(preguntas.map((p) => p.imagenes.length), [0, 1]);
  assert.equal(sinPasos.almacen.resumenes()[0]!.clase, "receta");
});

test("si el video falla, la receta se arma igual con el texto y queda avisado", async () => {
  const { almacen, cola } = montar(proveedorFalso({ recetas: [recetaIA()] }).proveedor, { descargarVideos: async () => { throw new Error("bloqueado"); } });
  almacen.agregarPost({ codigo: AAA, url: null, conVideo: true });
  await cola.avisar();
  assert.equal(almacen.post(AAA)!.estado, "listo");
  assert.match(almacen.post(AAA)!.mensaje!, /solo el texto.*bloqueado/);
  assert.equal(almacen.resumenes().length, 1);
});

test("un post con error no detiene a los demás", async () => {
  const { almacen, cola } = montar(proveedorFalso({ recetas: [recetaIA()] }).proveedor, { leerPost: async (url) => { if (url.includes(AAA)) throw new Error("privado"); return { autor: null, texto: "t", tieneVideo: true }; } });
  almacen.agregarPost({ codigo: AAA, url: null, conVideo: true });
  almacen.agregarPost({ codigo: BBB, url: null, conVideo: true });
  await cola.avisar();
  assert.deepEqual(almacen.posts().map((p) => [p.codigo, p.estado, p.mensaje]), [[BBB, "listo", null], [AAA, "error", "privado"]]);
});

test("lo editado a mano no se pisa al reprocesar, y se puede restaurar", async () => {
  const { almacen, cola, pedir } = montar(proveedorFalso({ recetas: [recetaIA()] }).proveedor);
  almacen.agregarPost({ codigo: AAA, url: null, conVideo: true });
  await cola.avisar();
  const r = (await (await pedir("/api/recetas/1")).json()) as RecetaGuardada;
  assert.equal((await pedir("/api/recetas/1", "PUT", { ...r.datos, titulo: "La mía" })).status, 200);
  assert.equal((await pedir("/api/recetas/1", "PUT", { titulo: "rota" })).status, 400);
  assert.equal((await pedir(`/api/posts/${AAA}/procesar`, "POST", { conVideo: true })).status, 409);
  assert.throws(() => almacen.guardarRecetas(AAA, []), /editadas a mano/);
  assert.equal(almacen.receta(1)!.datos.titulo, "La mía");
  await pedir("/api/recetas/1/restaurar", "POST");
  assert.equal(almacen.receta(1)!.datos.titulo, "Tortilla");
});

test("agregar enlaces: cuenta nuevos y repetidos, y rechaza un texto sin enlaces", async () => {
  const { cola, pedir } = montar(proveedorFalso({ recetas: [recetaIA()] }).proveedor);
  const enlaces = `https://www.instagram.com/p/${AAA}/ https://www.instagram.com/reel/${BBB}/`;
  assert.deepEqual(await (await pedir("/api/posts", "POST", { enlaces, conVideo: true })).json(), { nuevos: 2, repetidos: 0 });
  assert.deepEqual(await (await pedir("/api/posts", "POST", { enlaces, conVideo: true })).json(), { nuevos: 0, repetidos: 2 });
  for (const enlaces of ["hola", "https://www.instagram.com/alguien/", "http://192.168.1.10/video"])
    assert.equal((await pedir("/api/posts", "POST", { enlaces, conVideo: true })).status, 400, enlaces);
  await cola.avisar();
});

test("TikTok, YouTube y otros sitios: cada post se lee desde su propio enlace, y su red se puede buscar", async () => {
  const leidos: string[] = [], bajados: string[] = [];
  const { almacen, cola, pedir } = montar(proveedorFalso({ recetas: [recetaIA()] }, { recetas: [recetaIA()] }, { recetas: [recetaIA()] }).proveedor, {
    leerPost: async (url) => { leidos.push(url); return { autor: "cocina", texto: "Tortilla: 2 huevos", tieneVideo: true }; },
    descargarVideos: async (url) => { bajados.push(url); return ["01.mp4"]; },
  });
  const enlaces = "https://www.tiktok.com/@cocina/video/7234567890123456789 https://youtu.be/AbCdEfGhIjK https://cocinademo.cl/v/1";
  assert.deepEqual(await (await pedir("/api/posts", "POST", { enlaces, conVideo: true })).json(), { nuevos: 3, repetidos: 0 });
  await cola.avisar();
  const urls = ["https://www.tiktok.com/@cocina/video/7234567890123456789", "https://www.youtube.com/watch?v=AbCdEfGhIjK", "https://cocinademo.cl/v/1"];
  assert.deepEqual(leidos, urls);
  assert.deepEqual(bajados, urls);
  assert.deepEqual(almacen.posts().map((p) => p.url).sort(), [...urls].sort());
  assert.ok(almacen.post("tt-7234567890123456789") && almacen.post("yt-AbCdEfGhIjK"));
  const busquedas = almacen.resumenes().map((r) => r.busqueda);
  for (const red of ["tiktok", "youtube", "cocinademo.cl"]) assert.ok(busquedas.some((b) => b.includes(red)), red);
});

test("los videos se sirven por rangos y no se puede salir de la carpeta", async () => {
  mkdirSync(path.join(tmp, AAA), { recursive: true });
  writeFileSync(path.join(tmp, AAA, "01.mp4"), "0123456789");
  const { pedir } = montar(proveedorFalso({}).proveedor);
  const r = await pedir(`/archivos/${AAA}/01.mp4`, "GET", undefined, { range: "bytes=2-4" });
  assert.deepEqual([r.status, r.headers.get("content-range"), await r.text()], [206, "bytes 2-4/10", "234"]);
  assert.equal(await (await pedir(`/archivos/${AAA}/01.mp4`, "GET", undefined, { range: "bytes=-3" })).text(), "789");
  assert.equal((await pedir(`/archivos/${AAA}/01.mp4`, "GET", undefined, { range: "bytes=50-" })).status, 416);
  for (const x of [`/archivos/${AAA}/..%2F..%2Fsecreto`, "/archivos/..%2Fx/01.mp4", `/archivos/${AAA}/post.json`]) assert.equal((await pedir(x)).status, 404, x);
});

test("otra página no puede escribir", async () => {
  const { pedir } = montar(proveedorFalso({}).proveedor);
  assert.equal((await pedir("/api/posts", "POST", { enlaces: "x", conVideo: true }, { origin: "https://malo.example" })).status, 403);
  assert.equal((await pedir("/api/recetas", "GET", undefined, { origin: "https://malo.example" })).status, 200);
});

test("lo que quedó a medias al apagar se retoma", () => {
  const archivo = path.join(tmp, "r.db");
  const a = new Almacen(archivo);
  a.agregarPost({ codigo: AAA, url: null, conVideo: true });
  a.cambiarPost(AAA, { estado: "procesando" });
  a.cerrar();
  const b = new Almacen(archivo);
  assert.equal(b.siguientePendiente()?.codigo, AAA);
  b.cerrar();
});

test("las fotos salen del video al pedirlas, y siguen estando después de borrarlo", async () => {
  const CCC = "CCCCC", carpeta = path.join(tmp, CCC);
  mkdirSync(carpeta, { recursive: true });
  execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc=s=180x320:r=30:d=8", "-pix_fmt", "yuv420p", path.join(carpeta, "01.mp4")]);
  const { proveedor } = proveedorFalso({ recetas: [recetaIA({ pasos: [paso("Batir", { video: 1, desde: 2, hasta: 4 }), paso("Servir", { video: 1, desde: 6, hasta: 9 })] })] });
  const { almacen, cola, pedir } = montar(proveedor);
  almacen.agregarPost({ codigo: CCC, url: null, conVideo: true });
  await cola.avisar();
  const portada = almacen.resumenes()[0]!.miniatura!;
  assert.match(portada, /^\/archivos\/CCCCC\/01-\d+\.jpg$/);
  const varias = await Promise.all([portada, portada, `/archivos/${CCC}/01-9999.jpg`].map((x) => pedir(x)));
  assert.deepEqual(varias.map((r) => [r.status, r.headers.get("content-type")]), Array(3).fill([200, "image/jpeg"]));
  assert.equal((await pedir(`/archivos/${CCC}/07-10.jpg`)).status, 404);

  assert.equal((await pedir(`/api/posts/${CCC}/videos`, "DELETE")).status, 200);
  assert.equal(existsSync(path.join(carpeta, "01.mp4")), false);
  const pasos = almacen.receta(1)!.datos.pasos;
  for (const { clip } of pasos) assert.equal((await pedir(`/archivos/${CCC}/01-${Math.round((clip!.inicio + clip!.fin) / 2 * 10)}.jpg`)).status, 200);
});

test("medir la calidad: se guarda por modelo, solo en pasos con clip, y sobrevive al reprocesar", async () => {
  const conClip = { recetas: [recetaIA({ pasos: [paso("Batir", { video: 1, desde: 2, hasta: 4 }), paso("Servir")] })] };
  const { almacen, cola, pedir } = montar(proveedorFalso(conClip).proveedor);
  almacen.agregarPost({ codigo: AAA, url: null, conVideo: true });
  await cola.avisar();
  const evaluar = (id: number, cambio: unknown) => pedir(`/api/recetas/${id}/evaluacion`, "PUT", cambio);
  const r = (await (await evaluar(1, { cocinable: true, clips: { 0: false } })).json()) as RecetaGuardada;
  assert.equal(r.modelo, "Falso · m");
  assert.deepEqual(r.evaluacion, { cocinable: true, clips: { 0: false } });
  assert.equal((await evaluar(1, { clips: { 1: true } })).status, 400, "el paso 2 no tiene clip");
  assert.equal((await evaluar(1, { cocinable: "sí" })).status, 400);
  const calidad = async () => (await (await pedir("/api/calidad")).json()) as { modelos: unknown[] };
  assert.deepEqual((await calidad()).modelos, [{ modelo: "Falso · m", recetas: { evaluadas: 1, buenas: 1 }, clips: { evaluados: 1, buenos: 0 } }]);

  // Desmarcar todo la saca de la cuenta.
  await evaluar(1, { cocinable: null, clips: { 0: null } });
  assert.deepEqual((await calidad()).modelos, []);

  // Reprocesar crea recetas nuevas sin respuestas, pero lo medido antes se conserva.
  await evaluar(1, { cocinable: false });
  await pedir(`/api/posts/${AAA}/procesar`, "POST", { conVideo: true });
  await cola.avisar();
  assert.equal(almacen.receta(1), null);
  assert.deepEqual(almacen.receta(2)!.evaluacion, { cocinable: null, clips: {} });
  assert.equal((await calidad()).modelos.length, 1);
  assert.equal((await pedir("/api/calidad", "DELETE")).status, 200);
  assert.deepEqual((await calidad()).modelos, []);
});

test("cocinadas: marcar, corregir y borrar cada vez", async () => {
  const { almacen, pedir } = montar(proveedorFalso({}).proveedor);
  almacen.agregarPost({ codigo: AAA, url: null, conVideo: false });
  almacen.guardarRecetas(AAA, [normalizar(recetaIA(), []), normalizar(recetaIA({ titulo: "Sopa" }), [])]);
  const marcar = (cuerpo: unknown, ruta = "/api/recetas/1/cocinadas", metodo = "POST") => pedir(ruta, metodo, cuerpo);
  const leer = async (r: Response) => ((await r.json()) as RecetaGuardada).cocinadas;
  const ultimas = () => almacen.resumenes().map((r) => r.cocinada);

  assert.deepEqual(ultimas(), [null, null]);
  await marcar({ fecha: "2026-12-01", porciones: 4, nota: " menos sal " });
  assert.deepEqual(await leer(await marcar({ fecha: "2026-11-20", porciones: null, nota: null })), [
    { id: 1, fecha: "2026-12-01", porciones: 4, nota: "menos sal" }, { id: 2, fecha: "2026-11-20", porciones: null, nota: null }], "la más nueva primero, aunque se anote después");
  assert.deepEqual(almacen.receta(2)!.cocinadas, [], "la otra receta del post no cuenta");
  assert.deepEqual(ultimas(), ["2026-12-01", null], "la biblioteca lleva la última fecha, no la última anotada");

  const mala = await marcar({ fecha: "2999-01-01", porciones: null, nota: null });
  assert.equal(mala.status, 400);
  assert.deepEqual(await mala.json(), { error: "La fecha no puede ser futura." });
  assert.equal((await marcar({ fecha: "2026-12-01", porciones: null, nota: null }, "/api/recetas/99/cocinadas")).status, 404);

  assert.deepEqual((await leer(await marcar({ fecha: "2026-12-02", porciones: 2, nota: null }, "/api/recetas/1/cocinadas/1", "PUT")))[0], { id: 1, fecha: "2026-12-02", porciones: 2, nota: null });
  for (const metodo of ["PUT", "DELETE"]) assert.equal((await marcar({ fecha: "2026-12-02", porciones: 2, nota: null }, "/api/recetas/2/cocinadas/1", metodo)).status, 404, "es de otra receta");
  assert.deepEqual((await leer(await pedir("/api/recetas/1/cocinadas/1", "DELETE"))).map((v) => v.id), [2]);
  assert.deepEqual(ultimas(), ["2026-11-20", null], "al borrar la última, vuelve la anterior");
});

test("cocinadas: volver a generar no las pierde ni las pasa a otra receta", () => {
  const a = new Almacen(":memory:");
  const r = (titulo: string) => normalizar(recetaIA({ titulo }), []);
  const veces = () => Object.fromEntries(a.resumenes().map((x) => [x.titulo, a.receta(x.id)!.cocinadas.map((v) => v.nota)]));
  const marcar = (titulo: string) => a.marcarCocinada(a.resumenes().find((x) => x.titulo === titulo)!.id, { fecha: "2026-12-01", porciones: null, nota: titulo });
  a.agregarPost({ codigo: AAA, url: null, conVideo: false });
  a.guardarRecetas(AAA, [r("Tortilla"), r("Sopa")]);
  marcar("Tortilla"); marcar("Sopa");

  a.guardarRecetas(AAA, [r("Sopa"), r("TORTILLÁ")]);
  assert.deepEqual(veces(), { Sopa: ["Sopa"], "TORTILLÁ": ["Tortilla"] }, "cambia el orden: manda el título");
  a.guardarRecetas(AAA, [r("Sopa"), r("Omelette")]);
  assert.deepEqual(veces(), { Sopa: ["Sopa"], Omelette: ["Tortilla"] }, "cambia un título: manda el lugar");
  a.guardarRecetas(AAA, [r("Guiso"), r("Sopa")]);
  assert.deepEqual(veces(), { Guiso: [], Sopa: ["Sopa"] }, "en el lugar de Omelette quedó Sopa, que ya existía: no se le suma");
  a.guardarRecetas(AAA, [r("Omelette")]);
  assert.deepEqual(veces(), { Omelette: ["Tortilla"] }, "vuelve a aparecer: la recupera");
  a.cerrar();
});

test("cocinadas: el historial trae todo, también lo que ya no tiene receta", async () => {
  const { almacen, pedir } = montar(proveedorFalso({}).proveedor);
  for (const codigo of [AAA, BBB]) { almacen.agregarPost({ codigo, url: null, conVideo: false }); almacen.cambiarPost(codigo, { miniatura: "01.jpg" }); }
  almacen.guardarRecetas(AAA, [normalizar(recetaIA(), [])]);
  almacen.guardarRecetas(BBB, [normalizar(recetaIA({ titulo: "Sopa" }), [])]);
  const marcar = (receta: number, fecha: string) => almacen.marcarCocinada(receta, { fecha, porciones: 2, nota: null });
  marcar(2, "2026-12-01"); marcar(1, "2026-12-03"); marcar(2, "2026-12-03"); marcar(1, "2026-11-01");
  almacen.editarReceta(2, { ...almacen.receta(2)!.datos, titulo: "Sopa de la casa" });
  almacen.borrarPost(AAA);
  const filas = (await (await pedir("/api/cocinadas")).json()) as VezCocinada[];
  const titulo = recetaIA().titulo, foto = `/archivos/${BBB}/01.jpg`;
  assert.deepEqual(filas.map((f) => [f.id, f.fecha, f.receta, f.titulo, f.miniatura]), [
    [3, "2026-12-03", 2, "Sopa de la casa", foto], [2, "2026-12-03", null, titulo, null], [1, "2026-12-01", 2, "Sopa de la casa", foto], [4, "2026-11-01", null, titulo, null]]);
});

test("cocinadas: se conservan al borrar el post, con el título que tenía la receta", () => {
  const archivo = path.join(tmp, "cocinadas.db");
  const a = new Almacen(archivo);
  a.agregarPost({ codigo: AAA, url: null, conVideo: false });
  a.guardarRecetas(AAA, [normalizar(recetaIA(), [])]);
  a.marcarCocinada(1, { fecha: "2026-12-01", porciones: 2, nota: null });
  a.editarReceta(1, { ...a.receta(1)!.datos, titulo: "Tortilla de la casa" });
  a.borrarPost(AAA);
  assert.equal(a.receta(1), null);
  a.cerrar();
  const db = new DatabaseSync(archivo);
  assert.deepEqual({ ...db.prepare("SELECT receta, titulo, fecha, porciones FROM cocinadas").get() }, { receta: null, titulo: "Tortilla de la casa", fecha: "2026-12-01", porciones: 2 });
  db.close();
});

test("nutrición: se calcula sola en las recetas completas, y si falla la receta queda lista igual", async () => {
  const { proveedor } = proveedorFalso({ recetas: [recetaIA(), recetaIA({ titulo: "A medias", clase: "incompleta", falta: "pasos" }), recetaIA({ titulo: "Sin porciones", porciones: { valor: null, estimado: false } })] });
  const bien = montar(proveedor);
  bien.almacen.agregarPost({ codigo: AAA, url: null, conVideo: true });
  await bien.cola.avisar();
  assert.deepEqual([1, 2, 3].map((id) => bien.almacen.receta(id)!.nutricion), [NUTRICION, null, null]);

  const mal = montar(proveedor, { estimarNutricion: async () => { throw new Error("sin cupo"); } });
  mal.almacen.agregarPost({ codigo: AAA, url: null, conVideo: true });
  await mal.cola.avisar();
  assert.deepEqual([mal.almacen.post(AAA)!.estado, mal.almacen.post(AAA)!.mensaje, mal.almacen.receta(1)!.nutricion], ["listo", null, null]);
});

test("nutrición: se pide desde la receta, y deja de valer si cambian los ingredientes", async () => {
  const { almacen, pedir } = montar(proveedorFalso({}).proveedor);
  almacen.agregarPost({ codigo: AAA, url: null, conVideo: false });
  almacen.guardarRecetas(AAA, [normalizar(recetaIA(), []), normalizar(recetaIA({ porciones: { valor: null, estimado: false } }), [])]);
  assert.deepEqual(((await (await pedir("/api/recetas/1/nutricion", "POST")).json()) as RecetaGuardada).nutricion, NUTRICION);
  assert.equal((await pedir("/api/recetas/2/nutricion", "POST")).status, 400, "sin porciones no hay «por porción»");
  assert.equal((await pedir("/api/recetas/99/nutricion", "POST")).status, 404);

  const { datos } = almacen.receta(1)!;
  almacen.editarReceta(1, { ...datos, titulo: "Otra", porciones: { valor: 4, estimado: false } });
  assert.deepEqual(almacen.receta(1)!.nutricion, NUTRICION, "cambiar el título o las porciones no la borra");
  assert.deepEqual(((await (await pedir("/api/recetas/1/schema.json")).json()) as { nutrition: Record<string, string> }).nutrition.calories, "250 kcal");
  almacen.editarReceta(1, { ...datos, ingredientes: [...datos.ingredientes, ingrediente("crema")] });
  assert.equal(almacen.receta(1)!.nutricion, null);
  almacen.restaurarReceta(1);
  assert.deepEqual(almacen.receta(1)!.nutricion, NUTRICION, "al restaurar vuelve a valer");
});

test("nutrición: un error del LLM llega a quien la pidió", async () => {
  const { almacen, pedir } = montar(proveedorFalso({}).proveedor, { estimarNutricion: async () => { throw new Error("Llegaste al límite de uso."); } });
  almacen.agregarPost({ codigo: AAA, url: null, conVideo: false });
  almacen.guardarRecetas(AAA, [normalizar(recetaIA(), [])]);
  const r = await pedir("/api/recetas/1/nutricion", "POST");
  assert.deepEqual([r.status, await r.json()], [502, { error: "Llegaste al límite de uso." }]);
});

test("una biblioteca anterior gana las columnas nuevas sin perder recetas", () => {
  const archivo = path.join(tmp, "vieja.db");
  const vieja = new DatabaseSync(archivo);
  vieja.exec(`CREATE TABLE posts (codigo TEXT PRIMARY KEY, url TEXT, autor TEXT, texto TEXT, transcripcion TEXT, videos TEXT NOT NULL DEFAULT '[]',
    miniatura TEXT, con_video INTEGER NOT NULL, estado TEXT NOT NULL DEFAULT 'pendiente', mensaje TEXT, orden INTEGER NOT NULL, creado TEXT NOT NULL DEFAULT (datetime('now')));
    CREATE TABLE recetas (id INTEGER PRIMARY KEY AUTOINCREMENT, post TEXT NOT NULL REFERENCES posts(codigo) ON DELETE CASCADE, original TEXT NOT NULL,
    editada TEXT, creado TEXT NOT NULL DEFAULT (datetime('now')));
    INSERT INTO posts (codigo, con_video, estado, orden) VALUES ('${AAA}', 0, 'listo', 1);`);
  vieja.prepare("INSERT INTO recetas (post, original) VALUES (?, ?)").run(AAA, JSON.stringify(normalizar(recetaIA(), [])));
  vieja.close();
  const a = new Almacen(archivo);
  assert.equal(a.receta(1)!.modelo, null);
  assert.equal(a.receta(1)!.nutricion, null);
  a.evaluar(1, { cocinable: true });
  assert.deepEqual(a.calidad(), [{ modelo: null, recetas: { evaluadas: 1, buenas: 1 }, clips: { evaluados: 0, buenos: 0 } }]);
  a.cerrar();
});

test("tableros: crear, renombrar y borrar, sin repetir nombres", () => {
  const a = new Almacen(":memory:");
  const cenas = a.crearTablero("Cenas rápidas");
  const fiesta = a.crearTablero("Fiesta");
  assert.deepEqual(a.tableros().map((t) => t.nombre), ["Fiesta", "Cenas rápidas"]);
  assert.throws(() => a.crearTablero("cenas RÁPIDAS"), NombreRepetido);
  assert.throws(() => a.renombrarTablero(fiesta.id, "Cenas rápidas"), NombreRepetido);
  assert.equal(a.renombrarTablero(fiesta.id, "Para invitados"), true);
  assert.equal(a.renombrarTablero(999, "Otro"), false);
  assert.equal(a.borrarTablero(cenas.id), true);
  assert.equal(a.borrarTablero(cenas.id), false);
  assert.deepEqual(a.tableros().map((t) => t.nombre), ["Para invitados"]);
  a.cerrar();
});

test("tableros: guardan posts, sobreviven al reprocesar y se van con el post", () => {
  const a = new Almacen(":memory:");
  const t1 = a.crearTablero("Uno"), t2 = a.crearTablero("Dos");
  a.agregarPost({ codigo: AAA, url: null, conVideo: false });
  a.agregarPost({ codigo: BBB, url: null, conVideo: false });
  a.guardarRecetas(AAA, [normalizar(recetaIA(), []), normalizar(recetaIA({ titulo: "Sopa" }), [])]);
  a.guardarRecetas(BBB, [normalizar(recetaIA({ titulo: "Queque" }), [])]);

  a.ponerTableros(AAA, [t1.id, t2.id]);
  const tablerosDe = (titulo: string) => a.resumenes().find((r) => r.titulo === titulo)!.tableros.sort();
  assert.deepEqual(tablerosDe("Tortilla"), [t1.id, t2.id].sort());
  assert.deepEqual(tablerosDe("Sopa"), [t1.id, t2.id].sort(), "las dos recetas del post quedan guardadas");
  assert.deepEqual(tablerosDe("Queque"), []);
  assert.match(a.resumenes()[0]!.creado, /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/);

  a.ponerTableros(AAA, [t2.id]);
  assert.deepEqual(tablerosDe("Tortilla"), [t2.id]);
  assert.throws(() => a.ponerTableros(AAA, [t1.id, 999]), RangeError);
  assert.deepEqual(tablerosDe("Tortilla"), [t2.id], "si un tablero no existe, no cambia nada");

  a.guardarRecetas(AAA, [normalizar(recetaIA({ titulo: "Tortilla nueva" }), [])]);
  assert.deepEqual(tablerosDe("Tortilla nueva"), [t2.id], "reprocesar no pierde los tableros");
  assert.deepEqual(a.receta(a.resumenes().find((r) => r.titulo === "Tortilla nueva")!.id)!.tableros, [t2.id]);

  a.agregarATableros([AAA, BBB], [t1.id]);
  a.agregarATableros([AAA], [t1.id]);
  assert.deepEqual(tablerosDe("Queque"), [t1.id]);
  assert.deepEqual(tablerosDe("Tortilla nueva"), [t1.id, t2.id].sort());
  assert.equal(a.existenTableros([t1.id, t2.id]), true);
  assert.equal(a.existenTableros([t1.id, 999]), false);

  a.borrarTablero(t1.id);
  assert.equal(a.resumenes().length, 2, "borrar un tablero no borra recetas");
  a.borrarPost(AAA);
  assert.equal(a.resumenes().length, 1);
  a.cerrar();
});

test("API de tableros: validar, crear, renombrar, borrar y guardar posts", async () => {
  const { almacen, pedir } = montar(proveedorFalso({ recetas: [recetaIA()] }).proveedor);
  const crear = (nombre: unknown) => pedir("/api/tableros", "POST", { nombre });

  assert.equal((await crear("   ")).status, 400);
  assert.equal((await crear("x".repeat(41))).status, 400);
  const r = await crear("  Cenas rápidas ");
  assert.equal(r.status, 200);
  const cenas = await r.json();
  assert.equal(cenas.nombre, "Cenas rápidas");
  const repetido = await crear("CENAS RÁPIDAS");
  assert.equal(repetido.status, 409);
  assert.equal((await repetido.json()).error, "Ya tienes un tablero con ese nombre.");
  assert.deepEqual((await (await pedir("/api/tableros")).json()).map((t: { nombre: string }) => t.nombre), ["Cenas rápidas"]);
  assert.equal((await crear("Caf\u00e9")).status, 200);
  assert.equal((await crear("Cafe\u0301")).status, 409, "NFC y NFD son el mismo nombre");

  assert.equal((await pedir(`/api/tableros/${cenas.id}`, "PUT", { nombre: "Rápidas" })).status, 200);
  assert.equal((await pedir("/api/tableros/999", "PUT", { nombre: "Otro" })).status, 404);
  assert.equal((await pedir("/api/tableros/999", "PUT", { nombre: "Rápidas" })).status, 404, "404 aunque el nombre esté repetido");

  almacen.agregarPost({ codigo: AAA, url: null, conVideo: false });
  almacen.guardarRecetas(AAA, [normalizar(recetaIA(), [])]);
  assert.equal((await pedir(`/api/posts/${AAA}/tableros`, "PUT", { tableros: [cenas.id, 999] })).status, 400);
  assert.equal((await pedir(`/api/posts/${AAA}/tableros`, "PUT", { tableros: [cenas.id] })).status, 200);
  assert.equal((await pedir(`/api/posts/${AAA}/tableros`, "PUT", { tableros: Array.from({ length: 201 }, (_, i) => i + 1) })).status, 400);
  assert.equal((await pedir(`/api/posts/ZZZZZ/tableros`, "PUT", { tableros: [] })).status, 404);
  const [resumen] = await (await pedir("/api/recetas")).json();
  assert.deepEqual(resumen.tableros, [cenas.id]);
  assert.equal(typeof resumen.creado, "string");
  assert.deepEqual((await (await pedir(`/api/recetas/${resumen.id}`)).json()).tableros, [cenas.id]);

  assert.equal((await pedir(`/api/tableros/${cenas.id}`, "DELETE")).status, 200);
  assert.equal((await pedir(`/api/tableros/${cenas.id}`, "DELETE")).status, 404);
  assert.equal((await (await pedir("/api/recetas")).json()).length, 1);
});

test("al agregar enlaces se pueden elegir tableros, también para posts repetidos", async () => {
  const { almacen, pedir } = montar(proveedorFalso({ recetas: [recetaIA()] }).proveedor, { leerPost: () => new Promise(() => {}) });
  const t = almacen.crearTablero("Fiesta");
  almacen.agregarPost({ codigo: BBB, url: null, conVideo: false });
  const enlaces = `https://www.instagram.com/p/${AAA}/ https://www.instagram.com/p/${BBB}/`;

  assert.equal((await pedir("/api/posts", "POST", { enlaces, conVideo: false, tableros: [999] })).status, 400);
  assert.equal(almacen.post(AAA), null, "si un tablero no existe, no se agrega nada");
  const r = await (await pedir("/api/posts", "POST", { enlaces, conVideo: false, tableros: [t.id] })).json();
  assert.deepEqual(r, { nuevos: 1, repetidos: 1 });
  almacen.guardarRecetas(AAA, [normalizar(recetaIA(), [])]);
  almacen.guardarRecetas(BBB, [normalizar(recetaIA({ titulo: "Sopa" }), [])]);
  assert.deepEqual(almacen.resumenes().map((x) => x.tableros), [[t.id], [t.id]]);
});

test("la subida a mano también acepta tableros", async () => {
  const { almacen, app } = montar(proveedorFalso({ recetas: [recetaIA()] }).proveedor, { leerPost: () => new Promise(() => {}) });
  const t = almacen.crearTablero("Fiesta");
  const enviar = (ids: string[]) => {
    const f = new FormData();
    f.set("texto", "Tortilla: 2 huevos");
    for (const id of ids) f.append("tableros", id);
    return app.request("http://localhost/api/posts/manual", { method: "POST", headers: { host: "localhost" }, body: f });
  };
  assert.equal((await enviar(["999"])).status, 400);
  assert.equal((await enviar([String(t.id)])).status, 200);
  const codigo = almacen.posts()[0]!.codigo;
  almacen.guardarRecetas(codigo, [normalizar(recetaIA(), [])]);
  assert.deepEqual(almacen.resumenes()[0]!.tableros, [t.id]);
});

test("compras: marcar lo que se tiene, sumar a la lista, comprar y vaciar", async () => {
  const { almacen, pedir } = montar(proveedorFalso({}).proveedor);
  for (const [codigo, titulo] of [[AAA, "Tortilla"], [BBB, "Sopa"]] as const) { almacen.agregarPost({ codigo, url: null, conVideo: false }); almacen.guardarRecetas(codigo, [normalizar(recetaIA({ titulo }), [])]); }
  const [huevo, queso] = ["huevo", "queso"].map(claveDe) as [string, string];
  const cambiar = async (id: number, c: unknown) => ((await (await pedir(`/api/recetas/${id}/compra`, "PUT", c)).json()) as RecetaGuardada).compra;
  const lista = async (metodo = "GET", cuerpo?: unknown) => ((await (await pedir("/api/compras", metodo, cuerpo)).json()) as RecetaEnLista[]).map((r) => [r.titulo, r.compra.marcas]);

  assert.deepEqual(almacen.receta(1)!.compra, { enLista: false, porciones: null, marcas: {} });
  assert.deepEqual(await cambiar(1, { marcas: { [huevo]: "tengo" } }), { enLista: false, porciones: null, marcas: { [huevo]: "tengo" } });
  assert.deepEqual(await lista(), [], "marcar no la suma a la lista");
  await cambiar(2, { enLista: true, porciones: 4 });
  await cambiar(1, { enLista: true, porciones: 2 });
  await cambiar(2, { porciones: 6 });
  assert.deepEqual(await lista(), [["Sopa", {}], ["Tortilla", { [huevo]: "tengo" }]], "en el orden en que se sumaron");

  assert.deepEqual(await lista("PUT", { clave: huevo, comprado: true }), [["Sopa", { [huevo]: "comprado" }], ["Tortilla", { [huevo]: "tengo" }]]);
  assert.deepEqual(await lista("PUT", { clave: queso, comprado: true }), [["Sopa", { [huevo]: "comprado", [queso]: "comprado" }], ["Tortilla", { [huevo]: "tengo", [queso]: "comprado" }]]);
  assert.deepEqual((await cambiar(2, { marcas: { [huevo]: null } })).marcas, { [queso]: "comprado" });
  assert.deepEqual((await cambiar(2, { marcas: { [huevo]: "comprado" } })).marcas, { [huevo]: "comprado", [queso]: "comprado" }, "deshacer devuelve lo comprado como comprado");
  assert.deepEqual(await lista("DELETE"), []);
  assert.deepEqual(almacen.receta(2)!.compra, { enLista: false, porciones: 6, marcas: { [huevo]: "tengo", [queso]: "tengo" } }, "la receta recuerda lo comprado");

  assert.equal((await pedir("/api/recetas/99/compra", "PUT", {})).status, 404);
  assert.equal((await pedir("/api/recetas/1/compra", "PUT", { marcas: { x: "quizás" } })).status, 400);
  assert.equal((await pedir("/api/recetas/1/compra", "PUT", { porciones: 0 })).status, 400);
});

test("compras: cocinarla gasta lo que había, y volver a generar no pierde la lista", () => {
  const a = new Almacen(":memory:");
  a.agregarPost({ codigo: AAA, url: null, conVideo: false });
  a.guardarRecetas(AAA, [normalizar(recetaIA(), []), normalizar(recetaIA({ titulo: "Sopa" }), [])]);
  const c = { enLista: true, porciones: 4, marcas: { huevo: "tengo" as const } };
  a.cambiarCompra(2, c);
  a.guardarRecetas(AAA, [normalizar(recetaIA({ titulo: "Sopa" }), []), normalizar(recetaIA(), [])]);
  const [sopa, tortilla] = a.idsDe(AAA) as [number, number];
  assert.deepEqual(a.receta(sopa)!.compra, c);
  assert.equal(a.receta(tortilla)!.compra.enLista, false);

  a.marcarCocinada(sopa, { fecha: "2020-01-01", porciones: 2, nota: null });
  assert.deepEqual(a.receta(sopa)!.compra, c, "anotar una vez antigua no borra lo comprado para la próxima");
  a.marcarCocinada(sopa, { fecha: diaLocal(), porciones: 2, nota: null });
  assert.deepEqual(a.receta(sopa)!.compra, { enLista: false, porciones: null, marcas: {} });
  a.cambiarCompra(sopa, c);
  a.borrarPost(AAA);
  assert.deepEqual(a.compras(), []);
  a.cerrar();
});

test("la app instalable: el service worker y los íconos se sirven sin caché larga, y lo compartido abre la app", async () => {
  for (const [nombre, tipo] of ([["sw.js", "text/javascript"], ["icono-192.png", "image/png"], ["icono-apple.png", "image/png"], ["app.webmanifest", "application/manifest+json"]] as const)) {
    writeFileSync(path.join(tmp, nombre), "x");
    const r = await montar(proveedorFalso().proveedor).pedir("/" + nombre);
    assert.equal(r.status, 200, nombre);
    assert.ok(r.headers.get("content-type")!.startsWith(tipo), nombre);
    assert.equal(r.headers.get("cache-control"), "no-cache");
  }
  writeFileSync(path.join(tmp, "index.html"), "<!doctype html>");
  const compartido = await montar(proveedorFalso().proveedor).pedir("/?text=" + encodeURIComponent("Mira https://www.instagram.com/reel/AAAAA/"));
  assert.equal(compartido.status, 200);
  assert.equal(await compartido.text(), "<!doctype html>");
});
