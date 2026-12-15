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
/**
 * La cuenta del admin. Sin ella, la app funciona sin inicio de sesión y con una sola biblioteca.
 * `antigua`: viene de RECETAS_CONTRASENA, de antes de las cuentas; su usuario es «admin».
 */
export const ADMIN: { usuario: string; contrasena: string; antigua: boolean } | null = process.env.RECETAS_ADMIN_CONTRASENA
  ? { usuario: process.env.RECETAS_ADMIN_USUARIO || "admin", contrasena: process.env.RECETAS_ADMIN_CONTRASENA, antigua: false }
  : process.env.RECETAS_CONTRASENA ? { usuario: "admin", contrasena: process.env.RECETAS_CONTRASENA, antigua: true } : null;
