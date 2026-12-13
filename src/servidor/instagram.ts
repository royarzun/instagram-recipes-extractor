import { readdir, rename, rm } from "node:fs/promises";
import path from "node:path";
import { ejecutar } from "./proceso.ts";

const ENLACE = /(?:https?:\/\/)?(?:www\.|m\.)?instagram\.com\/(?:[\w.]+\/)?(?:p|reels?|tv)\/([\w-]{5,40})/gi;

/** Códigos de todos los posts que aparecen en un texto cualquiera, sin repetir. */
export function codigosEn(texto: string): string[] {
  return [...new Set([...texto.matchAll(ENLACE)].map((m) => m[1]!))];
}

export const esCodigo = (c: string) => /^[\w-]{5,40}$/.test(c);
export const urlDe = (codigo: string) => `https://www.instagram.com/p/${codigo}/`;

/** Siempre sin sesión: nunca se usan cookies ni contraseñas de Instagram. */
function ytdlp(args: string[], limiteMs?: number) {
  const comunes = ["--ignore-config", "--no-warnings", "--no-progress", ...args];
  return process.env.YTDLP
    ? ejecutar(process.env.YTDLP, comunes, { limiteMs })
    : ejecutar("uvx", ["--quiet", "yt-dlp@latest", ...comunes], { limiteMs });
}

function explicar(e: unknown): Error {
  const m = e instanceof Error ? e.message : String(e);
  if (/empty media response|login|rate.?limit|not available|429|401/i.test(m))
    return new Error("Instagram no dejó leer este post sin iniciar sesión. Puede ser privado, o un bloqueo temporal: prueba más tarde o súbelo a mano.");
  return new Error(`No se pudo leer el post: ${m}`);
}

export async function leerPost(codigo: string): Promise<{ autor: string | null; texto: string; tieneVideo: boolean }> {
  try {
    const j = JSON.parse((await ytdlp(["--ignore-no-formats-error", "-J", "--", urlDe(codigo)], 90_000)).toString());
    if (!j) throw new Error("respuesta vacía");
    const partes: any[] = j.entries ?? [j];
    return {
      autor: j.channel ?? j.uploader ?? partes[0]?.channel ?? null,
      texto: j.description ?? partes[0]?.description ?? "",
      tieneVideo: partes.some((p) => p?.formats?.length),
    };
  } catch (e) { throw explicar(e); }
}

/** Descarga los videos a una carpeta aparte y los mueve recién cuando están completos. */
export async function descargarVideos(codigo: string, destino: string): Promise<string[]> {
  const tmp = path.join(destino, ".descarga");
  await rm(tmp, { recursive: true, force: true });
  try {
    await ytdlp(["--max-filesize", "300M", "-f", "bv*[ext=mp4]+ba[ext=m4a]/b[ext=mp4]/bv*+ba/b", "--merge-output-format", "mp4",
      "-o", path.join(tmp, "%(playlist_index|1)s.%(ext)s"), "--", urlDe(codigo)], 300_000);
    const bajados = (await readdir(tmp)).filter((n) => /^\d+\.mp4$/.test(n)).sort((a, b) => parseInt(a) - parseInt(b));
    const nombres = bajados.map((_, i) => `${String(i + 1).padStart(2, "0")}.mp4`);
    for (const [i, n] of bajados.entries()) await rename(path.join(tmp, n), path.join(destino, nombres[i]!));
    return nombres;
  } catch (e) { throw explicar(e); } finally { await rm(tmp, { recursive: true, force: true }); }
}
