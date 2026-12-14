// Uso: RECETAS_DATOS=/copia/de/datos node scripts/comparar.ts --proveedor ollama --modelo qwen2.5vl:7b [--posts A,B] [--json salida.json]
//
// Vuelve a armar las recetas de los posts ya procesados con otro LLM y las compara con las guardadas, sin escribir nada en la
// base. Sirve para elegir modelo antes de cambiarlo en Ajustes: dice si respeta el formato, cuánto tarda y cuánto se parece su
// resultado al de referencia (ingredientes, número de pasos y momentos del video). No reemplaza la evaluación humana de la
// app («¿Salió bien?»): dos modelos pueden coincidir y estar los dos equivocados.
import { existsSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { claveDe } from "../src/comun/compras.ts";
import type { Receta } from "../src/comun/receta.ts";

const { values: op } = parseArgs({ options: {
  proveedor: { type: "string" }, modelo: { type: "string" }, posts: { type: "string" }, json: { type: "string" },
  "solo-texto": { type: "boolean", default: false },
} });
if (!process.env.RECETAS_DATOS || !op.proveedor || !op.modelo) {
  console.error("Uso: RECETAS_DATOS=/copia/de/datos node scripts/comparar.ts --proveedor <id> --modelo <modelo> [--posts A,B] [--json archivo]");
  process.exit(1);
}
const { DATOS } = await import("../src/servidor/config.ts");
if (!existsSync(path.join(DATOS, "recetas.db"))) { console.error(`No hay recetas en ${DATOS}.`); process.exit(1); }
const { Almacen } = await import("../src/servidor/almacen.ts");
const { cargarProveedores } = await import("../src/servidor/llm/index.ts");
const { extraerRecetas } = await import("../src/servidor/extraer.ts");
const { capturar } = await import("../src/servidor/video.ts");

const proveedor = (await cargarProveedores()).find((p) => p.id === op.proveedor);
if (!proveedor) { console.error(`«${op.proveedor}» no está configurado en .env.`); process.exit(1); }

/** Coincidencia de dos conjuntos: 1 si son iguales, 0 si no comparten nada. */
const jaccard = (a: Set<string>, b: Set<string>) => (a.size + b.size ? [...a].filter((x) => b.has(x)).length / new Set([...a, ...b]).size : 1);

/** Cuánto coinciden los tramos de video que cubren los clips de dos recetas (intersección sobre unión, en segundos). */
function solapeClips(a: Receta, b: Receta): number | null {
  const tramos = (r: Receta) => r.pasos.flatMap((p) => (p.clip ? [p.clip] : []));
  const ta = tramos(a), tb = tramos(b);
  if (!ta.length && !tb.length) return null;
  const PASO = 0.1, cubre = (t: typeof ta, v: number, s: number) => t.some((c) => c.video === v && s >= c.inicio && s < c.fin);
  const fin = Math.max(...[...ta, ...tb].map((c) => c.fin)), videos = new Set([...ta, ...tb].map((c) => c.video));
  let inter = 0, union = 0;
  for (const v of videos) for (let s = 0; s < fin; s += PASO) {
    const x = cubre(ta, v, s), y = cubre(tb, v, s);
    if (x && y) inter++;
    if (x || y) union++;
  }
  return union ? inter / union : null;
}

interface Fila {
  post: string; ok: boolean; error?: string; segundos: number; recetas: [number, number];
  clase?: boolean; ingredientes?: number; pasos?: [number, number]; conClip?: number; clips?: number | null; estimados?: number;
  /** Solo va al JSON, para revisar a mano. */
  detalle?: { nueva: Receta; referencia: Receta };
}

const almacen = new Almacen(path.join(DATOS, "recetas.db"));
const pedidos = op.posts?.split(",");
const posts = almacen.resumenes().map((r) => r.codigo).filter((c, i, t) => t.indexOf(c) === i)
  .map((c) => almacen.post(c)!).filter((p) => p.estado === "listo" && p.videos.length && (!pedidos || pedidos.includes(p.codigo)));
console.error(`${posts.length} posts, con ${proveedor.nombre} · ${op.modelo}${op["solo-texto"] ? ", solo texto" : ""}`);

const filas: Fila[] = [];
for (const post of posts) {
  const referencia = almacen.recetasDe(post.codigo);
  const inicio = performance.now();
  try {
    const capturas = [];
    if (!op["solo-texto"]) for (const [i, v] of post.videos.entries()) capturas.push(await capturar(path.join(DATOS, "videos", post.codigo, v), i + 1));
    const nuevas = await extraerRecetas(proveedor, op.modelo, { texto: post.texto ?? "", transcripcion: post.transcripcion ?? "", capturas });
    const [a, b] = [nuevas[0]!, referencia[0]!];
    const claves = (r: Receta) => new Set(r.ingredientes.map((i) => claveDe(i.nombre)));
    filas.push({
      post: post.codigo, ok: true, segundos: (performance.now() - inicio) / 1000, recetas: [nuevas.length, referencia.length],
      clase: a.clase === b.clase, ingredientes: jaccard(claves(a), claves(b)), pasos: [a.pasos.length, b.pasos.length],
      conClip: a.pasos.length ? a.pasos.filter((p) => p.clip).length / a.pasos.length : 0, clips: solapeClips(a, b),
      estimados: a.ingredientes.length ? a.ingredientes.filter((i) => i.estimado).length / a.ingredientes.length : 0,
      detalle: { nueva: a, referencia: b },
    });
  } catch (e) {
    filas.push({ post: post.codigo, ok: false, error: e instanceof Error ? e.message : String(e), segundos: (performance.now() - inicio) / 1000, recetas: [0, referencia.length] });
  }
  const f = filas.at(-1)!;
  console.error(`${f.ok ? "✓" : "✗"} ${post.codigo} ${f.segundos.toFixed(0)} s${f.error ? ` — ${f.error}` : ""}`);
}
almacen.cerrar();

// ---------- Informe ----------
const pct = (n: number | null | undefined) => (n == null ? "—" : `${Math.round(n * 100)} %`);
const media = (xs: (number | null | undefined)[]) => { const v = xs.filter((x): x is number => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
const buenas = filas.filter((f) => f.ok);
console.log(`### ${proveedor.nombre} · ${op.modelo}${op["solo-texto"] ? " (solo texto)" : ""}\n`);
console.log("| Post | Formato | Tiempo | Recetas | Misma clase | Ingredientes en común | Pasos (nuevo/ref.) | Pasos con clip | Solape de clips | Estimados |");
console.log("|---|:---:|---:|:---:|:---:|---:|:---:|---:|---:|---:|");
for (const f of filas) console.log(`| \`${f.post}\` | ${f.ok ? "✓" : `✗ ${f.error!.slice(0, 60)}`} | ${f.segundos.toFixed(0)} s | ${f.recetas.join("/")} | ${f.ok ? (f.clase ? "sí" : "no") : "—"} | ${pct(f.ingredientes)} | ${f.pasos?.join("/") ?? "—"} | ${pct(f.conClip)} | ${pct(f.clips)} | ${pct(f.estimados)} |`);
console.log(`\n**Resumen:** formato válido en ${buenas.length} de ${filas.length} · tiempo medio ${media(filas.map((f) => f.segundos))?.toFixed(0)} s · ` +
  `misma clase ${pct(media(buenas.map((f) => Number(f.clase))))} · ingredientes en común ${pct(media(buenas.map((f) => f.ingredientes)))} · ` +
  `pasos con clip ${pct(media(buenas.map((f) => f.conClip)))} · solape de clips ${pct(media(buenas.map((f) => f.clips)))}`);
if (op.json) writeFileSync(op.json, JSON.stringify({ proveedor: proveedor.id, modelo: op.modelo, filas }, null, 2));
