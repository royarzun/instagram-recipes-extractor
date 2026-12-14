// Semilla de desarrollo: una copia fija de tus recetas para desarrollar sin tocar `datos/`.
//
//   node scripts/semilla.ts guardar [origen]     copia origen (por defecto datos/) a semilla/
//   node scripts/semilla.ts cargar [destino]     reemplaza destino (por defecto datos-dev/) con semilla/
//   node scripts/semilla.ts cargar --si-falta    carga solo si destino aún no tiene base
//
// semilla/ y datos-dev/ no se suben al repo: traen contenido de terceros (videos y textos de los posts).
import { constants, cpSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const RAIZ = path.resolve(import.meta.dirname, "..");
const DATOS_REALES = path.join(RAIZ, "datos");
const SEMILLA = path.join(RAIZ, "semilla");
const BASE = "recetas.db";

const [orden, ...resto] = process.argv.slice(2);
const siFalta = resto.includes("--si-falta");
const carpeta = resto.find((a) => !a.startsWith("--"));

function salir(mensaje: string): never {
  console.error(mensaje);
  process.exit(1);
}

/** Copia los videos; en APFS clona los archivos, así que no ocupa espacio extra. */
function copiarVideos(origen: string, destino: string) {
  const videos = path.join(origen, "videos");
  if (existsSync(videos)) cpSync(videos, path.join(destino, "videos"), { recursive: true, mode: constants.COPYFILE_FICLONE });
  else mkdirSync(path.join(destino, "videos"), { recursive: true });
}

function guardar(origen: string) {
  const base = path.join(origen, BASE);
  if (!existsSync(base)) salir(`No hay ${BASE} en ${origen}.`);
  rmSync(SEMILLA, { recursive: true, force: true });
  mkdirSync(SEMILLA, { recursive: true });
  // VACUUM INTO deja una copia coherente aunque el servidor esté corriendo (incluye lo que sigue en el WAL).
  const db = new DatabaseSync(base, { readOnly: true });
  db.prepare("VACUUM INTO ?").run(path.join(SEMILLA, BASE));
  const { posts } = db.prepare("SELECT count(*) AS posts FROM posts").get() as { posts: number };
  const { recetas } = db.prepare("SELECT count(*) AS recetas FROM recetas").get() as { recetas: number };
  db.close();
  copiarVideos(origen, SEMILLA);
  console.log(`Semilla guardada en ${path.relative(RAIZ, SEMILLA)}/: ${posts} posts, ${recetas} recetas.`);
}

function cargar(destino: string) {
  if (destino === DATOS_REALES || destino === RAIZ) salir(`No cargo la semilla en ${destino}: usa una carpeta de desarrollo, como datos-dev/.`);
  if (!existsSync(path.join(SEMILLA, BASE))) salir("No hay semilla. Créala con: npm run semilla:guardar");
  if (existsSync(destino)) {
    if (siFalta && existsSync(path.join(destino, BASE))) return;
    // Solo borra carpetas vacías o que ya son datos de la app, para no llevarse otra cosa por delante.
    if (readdirSync(destino).length > 0 && !existsSync(path.join(destino, BASE))) salir(`${destino} no está vacía y no parece una carpeta de datos de la app.`);
    rmSync(destino, { recursive: true, force: true });
  }
  mkdirSync(destino, { recursive: true });
  cpSync(path.join(SEMILLA, BASE), path.join(destino, BASE));
  copiarVideos(SEMILLA, destino);
  console.log(`Semilla cargada en ${path.relative(RAIZ, destino) || destino}/.`);
}

if (orden === "guardar") guardar(path.resolve(carpeta ?? DATOS_REALES));
else if (orden === "cargar") cargar(path.resolve(carpeta ?? path.join(RAIZ, "datos-dev")));
else salir("Uso: node scripts/semilla.ts guardar [origen] | cargar [destino] [--si-falta]");
