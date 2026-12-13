import path from "node:path";
import { RAIZ } from "./config.ts";
import { ejecutar } from "./proceso.ts";

/** Transcribe en este equipo, con Whisper. Devuelve "" si el video no tiene voz. */
export async function transcribir(video: string): Promise<string> {
  return (await ejecutar("uv", ["run", "--quiet", "--script", path.join(RAIZ, "scripts/transcribir.py"), video], { limiteMs: 900_000 })).toString().trim();
}
