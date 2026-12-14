// Uso: RECETAS_DATOS=/copia/de/datos node scripts/comparar.ts --proveedor ollama --modelo qwen2.5vl:7b [--posts A,B] [--json salida.json]
//      node scripts/comparar.ts --desde salida.json     (vuelve a escribir el informe de una corrida anterior, sin llamar al LLM)
//
// Vuelve a armar las recetas de los posts ya procesados con otro LLM y las compara con las guardadas, sin escribir nada en la
// base. Sirve para elegir modelo antes de cambiarlo en Ajustes: dice si respeta el formato, cuánto tarda y cuánto se parece su
// resultado al de referencia (ingredientes, número de pasos y momentos del video). No reemplaza la evaluación humana de la
// app («¿Salió bien?»): dos modelos pueden coincidir y estar los dos equivocados.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { claveDe } from "../src/comun/compras.ts";
import type { Receta } from "../src/comun/receta.ts";

const { values: op } = parseArgs({ options: {
  proveedor: { type: "string" }, modelo: { type: "string" }, posts: { type: "string" }, json: { type: "string" }, desde: { type: "string" },
  "solo-texto": { type: "boolean", default: false },
} });

/** Una corrida: lo que respondió el modelo para cada post, junto a la receta de referencia. */
interface Corrida { proveedor: string; modelo: string; soloTexto: boolean; filas: Fila[] }
interface Fila { post: string; error?: string; segundos: number; recetas: [nuevas: number, referencia: number]; nueva?: Receta; referencia?: Receta }

// ---------- Medidas ----------

/** Dos ingredientes son el mismo si las palabras de uno están todas en el otro: «vino» y «vino tinto», «tomate» y «tomate perita». */
const mismo = (a: string, b: string) => {
  const [x, y] = [claveDe(a).split(" "), claveDe(b).split(" ")];
  return x.every((p) => y.includes(p)) || y.every((p) => x.includes(p));
};

/** Qué parte de los ingredientes de la referencia aparece en la receta nueva. */
function encontrados(nueva: Receta, ref: Receta): number {
  const buscados = [...new Set(ref.ingredientes.map((i) => claveDe(i.nombre)))];
  return buscados.length ? buscados.filter((b) => nueva.ingredientes.some((i) => mismo(i.nombre, b))).length / buscados.length : 1;
}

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

const parte = (n: number, total: number) => (total ? n / total : 0);
function medir(a: Receta, b: Receta) {
  return {
    clase: a.clase === b.clase, ingredientes: encontrados(a, b), pasos: [a.pasos.length, b.pasos.length],
    conClip: parte(a.pasos.filter((p) => p.clip).length, a.pasos.length), clips: solapeClips(a, b),
    estimados: parte(a.ingredientes.filter((i) => i.estimado).length, a.ingredientes.length),
  };
}

// ---------- Corrida ----------

async function correr(): Promise<Corrida> {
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

  const almacen = new Almacen(path.join(DATOS, "recetas.db"));
  const pedidos = op.posts?.split(",");
  const posts = [...new Set(almacen.resumenes().map((r) => r.codigo))].map((c) => almacen.post(c)!)
    .filter((p) => p.estado === "listo" && p.videos.length && (!pedidos || pedidos.includes(p.codigo)));
  console.error(`${posts.length} posts, con ${proveedor.nombre} · ${op.modelo}${op["solo-texto"] ? ", solo texto" : ""}`);

  const filas: Fila[] = [];
  for (const post of posts) {
    const referencia = almacen.recetasDe(post.codigo);
    const inicio = performance.now();
    const fila: Fila = { post: post.codigo, segundos: 0, recetas: [0, referencia.length], referencia: referencia[0] };
    try {
      const capturas = [];
      if (!op["solo-texto"]) for (const [i, v] of post.videos.entries()) capturas.push(await capturar(path.join(DATOS, "videos", post.codigo, v), i + 1));
      const nuevas = await extraerRecetas(proveedor, op.modelo, { texto: post.texto ?? "", transcripcion: post.transcripcion ?? "", capturas });
      Object.assign(fila, { recetas: [nuevas.length, referencia.length], nueva: nuevas[0] });
    } catch (e) { fila.error = e instanceof Error ? e.message : String(e); }
    fila.segundos = (performance.now() - inicio) / 1000;
    filas.push(fila);
    console.error(`${fila.error ? "✗" : "✓"} ${post.codigo} ${fila.segundos.toFixed(0)} s${fila.error ? ` — ${fila.error}` : ""}`);
  }
  almacen.cerrar();
  return { proveedor: proveedor.nombre, modelo: op.modelo, soloTexto: !!op["solo-texto"], filas };
}

const corrida: Corrida = op.desde ? JSON.parse(readFileSync(op.desde, "utf8")) : await correr();
if (op.json && !op.desde) writeFileSync(op.json, JSON.stringify(corrida, null, 2));

// ---------- Informe ----------

const pct = (n: number | null | undefined) => (n == null ? "—" : `${Math.round(n * 100)} %`);
const media = (xs: (number | null | undefined)[]) => { const v = xs.filter((x): x is number => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
const medidas = corrida.filas.map((f) => ({ f, m: f.nueva && f.referencia ? medir(f.nueva, f.referencia) : null }));
const buenas = medidas.flatMap(({ m }) => (m ? [m] : []));
/** La primera frase del error, para que la tabla no se desborde. */
const corto = (e: string) => e.split(/\.\s/)[0]!.replace(/^La respuesta de .*? quedó/, "quedó").slice(0, 50);

console.log(`### ${corrida.proveedor} · ${corrida.modelo}${corrida.soloTexto ? " (solo texto)" : ""}\n`);
console.log("| Post | Resultado | Tiempo | Recetas (nueva/ref.) | Misma clase | Ingredientes de la ref. | Pasos (nueva/ref.) | Pasos con clip | Solape de clips | Ingredientes estimados |");
console.log("|---|:---:|---:|:---:|:---:|---:|:---:|---:|---:|---:|");
for (const { f, m } of medidas) {
  console.log(`| \`${f.post}\` | ${f.error ? `✗ ${corto(f.error)}` : "✓"} | ${f.segundos.toFixed(0)} s | ${f.recetas.join("/")} | ${m ? (m.clase ? "sí" : "no") : "—"} | ` +
    `${pct(m?.ingredientes)} | ${m?.pasos.join("/") ?? "—"} | ${pct(m?.conClip)} | ${pct(m?.clips)} | ${pct(m?.estimados)} |`);
}
console.log(`\n**Resumen:** formato válido en ${buenas.length} de ${medidas.length} · tiempo medio ${media(corrida.filas.map((f) => f.segundos))?.toFixed(0)} s · ` +
  `misma clase ${pct(media(buenas.map((m) => Number(m.clase))))} · ingredientes de la referencia ${pct(media(buenas.map((m) => m.ingredientes)))} · ` +
  `pasos con clip ${pct(media(buenas.map((m) => m.conClip)))} · solape de clips ${pct(media(buenas.map((m) => m.clips)))} · ` +
  `ingredientes estimados ${pct(media(buenas.map((m) => m.estimados)))}`);
