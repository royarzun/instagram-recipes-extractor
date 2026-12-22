import { createReadStream } from "node:fs";
import { mkdir, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { Readable } from "node:stream";
import { Hono, type ErrorHandler, type MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { DatosCocinada } from "../comun/cocinadas.ts";
import { CambioCompra } from "../comun/compras.ts";
import { sePuedeCalcular } from "../comun/nutricion.ts";
import { CambioEvaluacion, META, Receta } from "../comun/receta.ts";
import { NombreRepetido, type Almacen } from "./almacen.ts";
import type { Cola } from "./cola.ts";
import { asegurarFoto, asegurarFotos } from "./fotos.ts";
import { fuentesEn } from "../comun/fuentes.ts";
import { esCodigo } from "./redes.ts";
import type { Proveedor } from "./llm/proveedor.ts";
import { aSchemaOrg } from "./schemaorg.ts";
import { duracion } from "./video.ts";

/** `ajustes`: dónde se guarda el LLM elegido, que es de toda la instalación. Si falta, es el mismo almacén. */
interface Partes { almacen: Almacen; cola: Cola; proveedores: Proveedor[]; videos: string; web: string; ajustes?: Almacen }

const TIPOS: Record<string, string> = { ".mp4": "video/mp4", ".jpg": "image/jpeg", ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json", ".png": "image/png", ".woff2": "font/woff2" };

export const falla = (status: 400 | 401 | 403 | 404 | 409 | 429 | 502, message: string) => new HTTPException(status, { message });

/** Otra página abierta en el navegador no debe poder escribir aquí. También pone las cabeceras de seguridad. */
export const seguridad: MiddlewareHandler = async (c, next) => {
  const origen = c.req.header("origin");
  if (c.req.method !== "GET" && c.req.method !== "HEAD" && origen && URL.parse(origen)?.host !== c.req.header("host")) throw falla(403, "Origen no permitido.");
  await next();
  c.header("x-content-type-options", "nosniff");
  c.header("referrer-policy", "no-referrer");
  c.header("content-security-policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'");
};

export const alFallar: ErrorHandler = (e, c) => {
  if (e instanceof HTTPException) return e.res ?? c.json({ error: e.message }, e.status);
  if (e instanceof z.ZodError) return c.json({ error: "Datos no válidos: " + z.prettifyError(e) }, 400);
  console.error(e);
  return c.json({ error: "Error interno. Revisa la terminal del servidor." }, 500);
};

/** Sirve un archivo con rangos: Safari no reproduce ni salta en un video sin ellos. */
async function archivo(ruta: string, rango: string | undefined, cache: string): Promise<Response> {
  const info = await stat(ruta).catch(() => null);
  if (!info?.isFile()) throw falla(404, "No existe.");
  const headers: Record<string, string> = { "content-type": TIPOS[path.extname(ruta)] ?? "application/octet-stream", "accept-ranges": "bytes", "cache-control": cache };
  const m = rango && /^bytes=(\d*)-(\d*)$/.exec(rango);
  let inicio = 0, fin = info.size - 1, status = 200;
  if (m && (m[1] || m[2])) {
    if (m[1]) { inicio = Number(m[1]); if (m[2]) fin = Math.min(fin, Number(m[2])); } else inicio = Math.max(0, info.size - Number(m[2]));
    if (inicio > fin) return new Response(null, { status: 416, headers: { "content-range": `bytes */${info.size}` } });
    status = 206;
    headers["content-range"] = `bytes ${inicio}-${fin}/${info.size}`;
  }
  headers["content-length"] = String(info.size ? fin - inicio + 1 : 0);
  return new Response(info.size ? (Readable.toWeb(createReadStream(ruta, { start: inicio, end: fin })) as ReadableStream) : null, { status, headers });
}

/** Las rutas de una biblioteca. Quién puede entrar lo decide acceso.ts, antes de llegar aquí. */
export function crearRutas({ almacen, cola, proveedores, videos, web, ajustes = almacen }: Partes) {
  const app = new Hono();
  app.onError(alFallar);
  app.use(seguridad);

  const codigo = (c: { req: { param(n: "codigo"): string } }) => {
    const v = c.req.param("codigo");
    if (!esCodigo(v) || !almacen.post(v)) throw falla(404, "Ese post no está en la biblioteca.");
    return v;
  };
  const receta = (c: { req: { param(n: "id"): string } }) => {
    const r = almacen.receta(Number(c.req.param("id")));
    if (!r) throw falla(404, "Esa receta no existe.");
    return r;
  };
  const nombreTablero = async (c: { req: { json(): Promise<unknown> } }) => {
    const nombre = z.object({ nombre: z.string() }).parse(await c.req.json()).nombre.trim().normalize("NFC");
    if (!nombre) throw falla(400, "Ponle un nombre al tablero.");
    if (nombre.length > 40) throw falla(400, "El nombre puede tener hasta 40 letras.");
    return nombre;
  };
  const sinRepetir = <T,>(f: () => T): T => {
    try { return f(); } catch (e) { if (e instanceof NombreRepetido) throw falla(409, e.message); throw e; }
  };
  const tablerosValidos = (ids: number[]) => {
    if (!ids.every(Number.isSafeInteger) || !almacen.existenTableros(ids)) throw falla(400, "Ese tablero ya no existe.");
    return ids;
  };

  app.get("/api/tableros", (c) => c.json(almacen.tableros()));
  app.post("/api/tableros", async (c) => { const nombre = await nombreTablero(c); return c.json(sinRepetir(() => almacen.crearTablero(nombre))); });
  app.put("/api/tableros/:id", async (c) => {
    const id = Number(c.req.param("id"));
    const nombre = await nombreTablero(c);
    if (!almacen.tableros().some((t) => t.id === id)) throw falla(404, "Ese tablero no existe.");
    sinRepetir(() => almacen.renombrarTablero(id, nombre));
    return c.json({ ok: true });
  });
  app.delete("/api/tableros/:id", (c) => {
    if (!almacen.borrarTablero(Number(c.req.param("id")))) throw falla(404, "Ese tablero no existe.");
    return c.json({ ok: true });
  });
  app.put("/api/posts/:codigo/tableros", async (c) => {
    const x = codigo(c);
    const { tableros } = z.object({ tableros: z.array(z.number()).max(200) }).parse(await c.req.json());
    almacen.ponerTableros(x, tablerosValidos(tableros));
    return c.json({ ok: true });
  });

  app.get("/api/recetas", (c) => c.json(almacen.resumenes()));
  app.get("/api/recetas/:id", (c) => c.json(receta(c)));
  app.get("/api/recetas/:id/schema.json", (c) => c.json(aSchemaOrg(receta(c))));
  app.put("/api/recetas/:id", async (c) => {
    const { id } = receta(c);
    almacen.editarReceta(id, Receta.parse(await c.req.json()));
    return c.json(almacen.receta(id));
  });
  app.post("/api/recetas/:id/restaurar", (c) => {
    const { id } = receta(c);
    almacen.restaurarReceta(id);
    return c.json(almacen.receta(id));
  });

  app.post("/api/recetas/:id/nutricion", async (c) => {
    const { id, datos } = receta(c);
    if (!sePuedeCalcular(datos)) throw falla(400, "Para calcularla, la receta necesita ingredientes y número de porciones.");
    try { await cola.calcularNutricion(id); } catch (e) { throw falla(502, e instanceof Error ? e.message : String(e)); }
    return c.json(receta(c));
  });

  app.put("/api/recetas/:id/compra", async (c) => {
    const { id } = receta(c);
    almacen.cambiarCompra(id, CambioCompra.parse(await c.req.json()));
    return c.json(almacen.receta(id));
  });
  app.get("/api/compras", (c) => c.json(almacen.compras()));
  app.put("/api/compras", async (c) => {
    const { clave, comprado } = z.object({ clave: z.string().max(300), comprado: z.boolean() }).parse(await c.req.json());
    almacen.comprar(clave, comprado);
    return c.json(almacen.compras());
  });
  app.delete("/api/compras", (c) => { almacen.vaciarCompras(); return c.json(almacen.compras()); });

  app.get("/api/cocinadas", (c) => c.json(almacen.cocinadas()));
  const cocinada = async (c: { req: { json(): Promise<unknown> } }) => {
    const r = DatosCocinada.safeParse(await c.req.json());
    if (!r.success) throw falla(400, r.error.issues[0]!.message);
    return r.data;
  };
  app.post("/api/recetas/:id/cocinadas", async (c) => {
    const { id } = receta(c);
    almacen.marcarCocinada(id, await cocinada(c));
    return c.json(almacen.receta(id));
  });
  app.put("/api/recetas/:id/cocinadas/:vez", async (c) => {
    const { id } = receta(c);
    if (!almacen.corregirCocinada(id, Number(c.req.param("vez")), await cocinada(c))) throw falla(404, "Esa fecha ya no está anotada.");
    return c.json(almacen.receta(id));
  });
  app.delete("/api/recetas/:id/cocinadas/:vez", (c) => {
    const { id } = receta(c);
    if (!almacen.borrarCocinada(id, Number(c.req.param("vez")))) throw falla(404, "Esa fecha ya no está anotada.");
    return c.json(almacen.receta(id));
  });

  app.put("/api/recetas/:id/evaluacion", async (c) => {
    const { id } = receta(c);
    const cambio = CambioEvaluacion.parse(await c.req.json());
    try { almacen.evaluar(id, cambio); } catch (e) { if (e instanceof RangeError) throw falla(400, e.message); throw e; }
    return c.json(almacen.receta(id));
  });
  app.get("/api/calidad", (c) => c.json({ meta: META, modelos: almacen.calidad() }));
  app.delete("/api/calidad", (c) => { almacen.borrarCalidad(); return c.json({ ok: true }); });

  app.get("/api/posts", (c) => c.json(almacen.posts()));
  app.post("/api/posts", async (c) => {
    const { enlaces, conVideo, tableros } = z.object({ enlaces: z.string().max(200_000), conVideo: z.boolean(), tableros: z.array(z.number()).max(200).default([]) }).parse(await c.req.json());
    const fuentes = fuentesEn(enlaces);
    if (!fuentes.length) throw falla(400, "No encontré ningún enlace. Pega uno de Instagram, TikTok, YouTube u otro sitio con video.");
    tablerosValidos(tableros);
    const nuevos = fuentes.filter((f) => almacen.agregarPost({ codigo: f.codigo, url: f.url, conVideo }));
    const codigos = fuentes.map((f) => f.codigo);
    almacen.agregarATableros(codigos, tableros);
    void cola.avisar();
    return c.json({ nuevos: nuevos.length, repetidos: codigos.length - nuevos.length });
  });
  app.post("/api/posts/manual", bodyLimit({ maxSize: 310 * 1024 * 1024, onError: () => { throw falla(400, "El video pesa más de 300 MB."); } }), async (c) => {
    const f = await c.req.formData();
    const texto = String(f.get("texto") ?? "").trim(), video = f.get("video"), enlace = String(f.get("enlace") ?? "");
    const conArchivo = video instanceof File && video.size > 0;
    if (!texto && !conArchivo) throw falla(400, "Pega el texto de la receta o elige un video.");
    const original = fuentesEn(enlace)[0];
    const pedidos = f.getAll("tableros");
    if (pedidos.length > 200) throw falla(400, "Son demasiados tableros.");
    const tableros = tablerosValidos(pedidos.map(Number));
    const id = original?.codigo ?? `manual-${randomBytes(6).toString("hex")}`;
    if (almacen.tieneEdiciones(id)) throw falla(409, "Ese post tiene recetas editadas por ti. Restaura la versión original antes de reemplazarlo.");
    if (almacen.post(id)?.estado === "procesando") throw falla(409, "Ese post se está procesando. Espera a que termine.");
    const carpeta = path.join(videos, id);
    if (conArchivo) {
      await mkdir(carpeta, { recursive: true });
      const ruta = path.join(carpeta, "01.mp4"), nuevo = path.join(carpeta, "nuevo.mp4");
      await writeFile(nuevo, video.stream());
      try { await duracion(nuevo); } catch { await rm(nuevo, { force: true }); throw falla(400, "Ese archivo no es un video válido."); }
      // Las fotos del video anterior ya no corresponden.
      for (const n of await readdir(carpeta)) if (/^\d\d(-\d+)?\.jpg$/.test(n)) await rm(path.join(carpeta, n), { force: true });
      await rm(ruta, { force: true });
      await rename(nuevo, ruta);
    }
    const datos = { texto, videos: conArchivo ? ["01.mp4"] : [] };
    if (!almacen.agregarPost({ codigo: id, url: original?.url ?? null, conVideo: conArchivo, ...datos })) {
      const antes = almacen.post(id)!;
      almacen.cambiarPost(id, { texto: texto || antes.texto || "", con_video: conArchivo || antes.con_video, estado: "pendiente",
        ...(conArchivo && { videos: datos.videos, transcripcion: null, miniatura: null }) });
    }
    almacen.agregarATableros([id], tableros);
    void cola.avisar();
    return c.json({ nuevos: 1, repetidos: 0 });
  });
  app.post("/api/posts/:codigo/procesar", async (c) => {
    const x = codigo(c);
    const { conVideo } = z.object({ conVideo: z.boolean() }).parse(await c.req.json());
    if (almacen.tieneEdiciones(x)) throw falla(409, "Este post tiene recetas editadas por ti. Restaura la versión original antes de reprocesar.");
    if (almacen.post(x)!.estado !== "procesando") almacen.cambiarPost(x, { estado: "pendiente", con_video: conVideo, mensaje: null });
    void cola.avisar();
    return c.json({ ok: true });
  });
  const libre = (x: string) => { if (almacen.post(x)!.estado === "procesando") throw falla(409, "Se está procesando. Espera a que termine."); };
  app.delete("/api/posts/:codigo", async (c) => {
    const x = codigo(c);
    libre(x);
    almacen.borrarPost(x);
    await rm(path.join(videos, x), { recursive: true, force: true });
    return c.json({ ok: true });
  });
  app.delete("/api/posts/:codigo/videos", async (c) => {
    const x = codigo(c);
    libre(x);
    await asegurarFotos(path.join(videos, x), almacen.recetasDe(x));
    for (const v of almacen.post(x)!.videos) await rm(path.join(videos, x, v), { force: true });
    almacen.cambiarPost(x, { videos: [] });
    return c.json({ ok: true });
  });

  app.get("/api/ajustes", (c) => c.json({
    proveedor: ajustes.ajuste("proveedor"), modelo: ajustes.ajuste("modelo"),
    proveedores: proveedores.map(({ id, nombre, modeloPorDefecto }) => ({ id, nombre, modeloPorDefecto })),
  }));
  app.get("/api/modelos/:proveedor", async (c) => {
    const p = proveedores.find((x) => x.id === c.req.param("proveedor"));
    if (!p) throw falla(404, "Ese proveedor no está configurado.");
    try { return c.json(await p.modelos()); } catch (e) { throw falla(400, e instanceof Error ? e.message : String(e)); }
  });
  app.put("/api/ajustes", async (c) => {
    const a = z.object({ proveedor: z.enum(proveedores.map((p) => p.id)), modelo: z.string().trim().min(1).max(200).regex(/^[^-\s]\S*$/) }).parse(await c.req.json());
    ajustes.guardarAjuste("proveedor", a.proveedor);
    ajustes.guardarAjuste("modelo", a.modelo);
    return c.json({ ok: true });
  });

  app.all("/api/*", () => { throw falla(404, "No existe."); });

  app.get("/archivos/:codigo/:nombre", async (c) => {
    const { codigo: x, nombre } = c.req.param();
    if (!esCodigo(x) || !/^\d\d(\.mp4|(-\d{1,5})?\.jpg)$/.test(nombre)) throw falla(404, "No existe.");
    if (nombre.includes("-")) await asegurarFoto(path.join(videos, x), nombre);
    return archivo(path.join(videos, x, nombre), c.req.header("range"), nombre.includes("-") ? "private, max-age=86400" : "private, no-cache");
  });
  app.get("/assets/:nombre{[\\w.-]+}", (c) => archivo(path.join(web, "assets", c.req.param("nombre")), undefined, "public, max-age=31536000, immutable"));
  app.get("/portada/:nombre{[1-4]\\.jpg}", (c) => archivo(path.join(web, "portada", c.req.param("nombre")), undefined, "public, max-age=86400"));
  app.get("/:nombre{(icono\\.svg|icono(-192|-apple)?\\.png|app\\.webmanifest|sw\\.js)}", (c) => archivo(path.join(web, c.req.param("nombre")), undefined, "no-cache"));
  app.get("*", () => archivo(path.join(web, "index.html"), undefined, "no-cache"));
  return app;
}
