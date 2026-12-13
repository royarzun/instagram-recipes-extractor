import { randomUUID } from "node:crypto";
import { mkdtemp, readdir, rename, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import type { Clip } from "../comun/receta.ts";
import { ejecutar } from "./proceso.ts";

const COLUMNAS = 5, FILAS = 4, ANCHO = 300;
const MAX_CAPTURAS = 200;

/** `total` capturas tomadas a `fps` por segundo; el LLM se refiere a ellas por número. */
export interface Muestreo { fps: number; total: number }
export interface Capturas extends Muestreo { hojas: Buffer[] }

export async function duracion(video: string): Promise<number> {
  const s = Number((await ejecutar("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", video])).toString());
  if (!(s > 0)) throw new Error("El archivo no es un video válido.");
  return s;
}

/** Dos capturas por segundo; menos en videos largos, para no pasar de MAX_CAPTURAS. */
export const fpsPara = (segundos: number) => Math.min(2, MAX_CAPTURAS / segundos);

export async function capturar(video: string, numero: number): Promise<Capturas> {
  const fps = fpsPara(await duracion(video));
  const tmp = await mkdtemp(path.join(os.tmpdir(), "recetas-"));
  try {
    await ejecutar("ffmpeg", ["-v", "error", "-i", video, "-vf", `fps=${fps}:round=down,scale=${ANCHO}:-2`, path.join(tmp, "%04d.jpg")]);
    const fotos = (await readdir(tmp)).sort().map((n) => path.join(tmp, n));
    if (!fotos.length) throw new Error("No se pudieron sacar capturas del video.");
    const alto = (await sharp(fotos[0]).metadata()).height;
    const hojas: Buffer[] = [];
    for (let k = 0; k < fotos.length; k += COLUMNAS * FILAS) {
      const grupo = fotos.slice(k, k + COLUMNAS * FILAS);
      const piezas = grupo.flatMap((input, i) => {
        const left = (i % COLUMNAS) * ANCHO, top = Math.floor(i / COLUMNAS) * alto;
        return [{ input, left, top }, { input: etiqueta(`${numero}:${k + i}`), left, top }];
      });
      hojas.push(await sharp({ create: { width: COLUMNAS * ANCHO, height: Math.ceil(grupo.length / COLUMNAS) * alto, channels: 3, background: "black" } })
        .composite(piezas).jpeg({ quality: 80 }).toBuffer());
    }
    return { fps, total: fotos.length, hojas };
  } finally { await rm(tmp, { recursive: true, force: true }); }
}

function etiqueta(texto: string): Buffer {
  const ancho = texto.length * 20 + 12;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="40"><rect width="100%" height="100%" fill="black"/>` +
    `<text x="6" y="31" font-family="DejaVu Sans, Helvetica, Arial, sans-serif" font-size="32" fill="yellow">${texto}</text></svg>`);
}

const CLIP_MINIMO = 0.8;

/**
 * Pasa números de captura a segundos. Con `round=down`, ffmpeg entrega el ÚLTIMO cuadro de cada intervalo: la captura n
 * ocurre casi en (n+1)/fps, no en n/fps. Sin compensarlo, los clips parten con el final de la escena anterior.
 */
export function aClip(video: number | null, desde: number | null, hasta: number | null, muestreos: Muestreo[]): Clip | null {
  if (video == null || desde == null || hasta == null) return null;
  const m = muestreos[video - 1];
  if (!m || ![video, desde, hasta].every(Number.isInteger) || desde < 0 || hasta < desde || hasta >= m.total) return null;
  const instante = (n: number) => (n + 1) / m.fps - 0.03;
  const inicio = instante(desde) - 0.05;
  const redondo = (n: number) => Math.round(n * 100) / 100;
  return { video, inicio: redondo(inicio), fin: redondo(Math.max(instante(hasta) + 0.03, inicio + CLIP_MINIMO)) };
}

/** Guarda como JPG el cuadro de ese segundo. Escribe aparte y renombra, para que nadie lea una foto a medias. */
export async function crearFoto(video: string, segundo: number, destino: string): Promise<void> {
  const t = Math.max(0, Math.min(segundo, (await duracion(video)) - 0.15));
  const tmp = `${destino}.${randomUUID()}.tmp`;
  try {
    await ejecutar("ffmpeg", ["-v", "error", "-y", "-ss", String(t), "-i", video, "-frames:v", "1", "-vf", "scale=720:-2", "-q:v", "4", "-f", "image2", "-update", "1", tmp]);
    await rename(tmp, destino);
  } finally { await rm(tmp, { force: true }); }
}

export const crearMiniatura = (video: string, destino: string) => crearFoto(video, 0.5, destino);
