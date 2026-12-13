import { access } from "node:fs/promises";
import path from "node:path";
import { mitadDe, nombreFoto, portadaDe } from "../comun/foto.ts";
import type { Receta } from "../comun/receta.ts";
import { crearFoto } from "./video.ts";

const A_LA_VEZ = 4;
const enCurso = new Map<string, Promise<void>>();
const espera: (() => void)[] = [];
let activas = 0;

async function porTurno(f: () => Promise<void>) {
  if (activas >= A_LA_VEZ) await new Promise<void>((r) => espera.push(r)); else activas++;
  try { await f(); } finally { const s = espera.shift(); if (s) s(); else activas--; }
}

/** Las fotos se sacan del video la primera vez que se piden, y quedan guardadas junto a él. */
export async function asegurarFoto(carpeta: string, nombre: string): Promise<void> {
  const m = /^(\d\d)-(\d{1,5})\.jpg$/.exec(nombre);
  const destino = path.join(carpeta, nombre);
  if (!m || (await access(destino).then(() => true, () => false))) return;
  const video = path.join(carpeta, `${m[1]}.mp4`);
  if (await access(video).then(() => false, () => true)) return;
  let p = enCurso.get(destino);
  if (!p) enCurso.set(destino, p = porTurno(() => crearFoto(video, Number(m[2]) / 10, destino)).finally(() => enCurso.delete(destino)));
  await p;
}

/** Todas las fotos que usan estas recetas. Se llama antes de borrar un video, para que la receta siga teniendo imágenes. */
export async function asegurarFotos(carpeta: string, recetas: Receta[]): Promise<void> {
  const momentos = recetas.flatMap((r) => [portadaDe(r), ...r.pasos.map((p) => p.clip && mitadDe(p.clip))]);
  await Promise.all(momentos.map((m) => m && asegurarFoto(carpeta, nombreFoto(m))));
}
