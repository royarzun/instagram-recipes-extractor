import { readdir, rename, rm } from "node:fs/promises";
import path from "node:path";
import { fuenteDe, NOMBRE_RED, sitioDe } from "../comun/fuentes.ts";
import { ejecutar } from "./proceso.ts";

export const esCodigo = (c: string) => /^[\w-]{5,40}$/.test(c);
/** Los posts guardados antes de aceptar otras redes pueden no tener enlace: eran todos de Instagram. */
export const urlDe = (codigo: string) => `https://www.instagram.com/p/${codigo}/`;

/** Siempre sin sesión: nunca se usan cookies ni contraseñas de ninguna red. */
function ytdlp(url: string, args: string[], limiteMs?: number) {
  // Un carrusel de Instagram trae varios videos; de un sitio cualquiera, una lista podría ser un canal entero.
  const tope = fuenteDe(url)?.red === "instagram" ? [] : ["--playlist-end", "10"];
  const comunes = ["--ignore-config", "--no-warnings", "--no-progress", ...tope, ...args, "--", url];
  return process.env.YTDLP
    ? ejecutar(process.env.YTDLP, comunes, { limiteMs })
    : ejecutar("uvx", ["--quiet", "yt-dlp@latest", ...comunes], { limiteMs });
}

/** Cómo se nombra el origen en los mensajes: «Instagram», «TikTok», «YouTube» o el sitio. */
function origen(url: string) {
  const f = fuenteDe(url);
  return !f || f.red === "otro" ? sitioDe(url) : NOMBRE_RED[f.red];
}

function explicar(e: unknown, url: string): Error {
  const m = e instanceof Error ? e.message : String(e);
  const quien = origen(url);
  if (/unsupported url/i.test(m))
    return new Error(`No se encontró un video en ${quien}. Si la receta está ahí, súbela a mano.`);
  if (/empty media response|login|sign in|rate.?limit|not available|429|401|403/i.test(m))
    return new Error(`${quien} no dejó leer este post sin iniciar sesión. Puede ser privado, o un bloqueo temporal: prueba más tarde o súbelo a mano.`);
  return new Error(`No se pudo leer el post: ${m}`);
}

export async function leerPost(url: string): Promise<{ autor: string | null; texto: string; tieneVideo: boolean }> {
  try {
    const j = JSON.parse((await ytdlp(url, ["--ignore-no-formats-error", "-J"], 90_000)).toString());
    if (!j) throw new Error("respuesta vacía");
    const partes: any[] = j.entries ?? [j];
    const red = fuenteDe(url)?.red;
    // En TikTok, `uploader` es el @usuario y `channel` el apodo; en las demás, `channel` es el nombre que se ve.
    const autor = red === "tiktok" ? j.uploader ?? j.channel : j.channel ?? j.uploader;
    return {
      autor: autor ?? partes[0]?.channel ?? partes[0]?.uploader ?? null,
      texto: [j.title && red !== "instagram" && red !== "tiktok" ? j.title : null, j.description ?? partes[0]?.description ?? ""].filter(Boolean).join("\n\n"),
      tieneVideo: partes.some((p) => p?.formats?.length),
    };
  } catch (e) { throw explicar(e, url); }
}

/** Descarga los videos a una carpeta aparte y los mueve recién cuando están completos. */
export async function descargarVideos(url: string, destino: string): Promise<string[]> {
  const tmp = path.join(destino, ".descarga");
  await rm(tmp, { recursive: true, force: true });
  try {
    await ytdlp(url, ["--max-filesize", "300M", "-f", "bv*[ext=mp4]+ba[ext=m4a]/b[ext=mp4]/bv*+ba/b", "--merge-output-format", "mp4",
      "-o", path.join(tmp, "%(playlist_index|1)s.%(ext)s")], 300_000);
    const bajados = (await readdir(tmp).catch(() => [])).filter((n) => /^\d+\.mp4$/.test(n)).sort((a, b) => parseInt(a) - parseInt(b));
    const nombres = bajados.map((_, i) => `${String(i + 1).padStart(2, "0")}.mp4`);
    for (const [i, n] of bajados.entries()) await rename(path.join(tmp, n), path.join(destino, nombres[i]!));
    return nombres;
  } catch (e) { throw explicar(e, url); } finally { await rm(tmp, { recursive: true, force: true }); }
}
