import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";

export const RAIZ = path.resolve(import.meta.dirname, "../..");
const env = path.join(RAIZ, ".env");
if (existsSync(env)) process.loadEnvFile(env);

export const DATOS = path.resolve(process.env.RECETAS_DATOS || path.join(RAIZ, "datos"));
mkdirSync(path.join(DATOS, "videos"), { recursive: true });

export const PUERTO = Number(process.env.RECETAS_PUERTO || 3210);
/** Solo este equipo, salvo que se abra a la red a propósito. */
export const HOST = process.env.RECETAS_HOST || "127.0.0.1";
export const CONTRASENA = process.env.RECETAS_CONTRASENA || "";
