import { z } from "zod";

/** Quien entra. El admin viene del archivo .env; las demás personas las crea él. */
export interface Persona { id: number; usuario: string; nombre: string; admin: boolean; temporal: boolean }
export interface PersonaListada extends Persona { creado: string; ingreso: string | null; recetas: number }

/** `abierto`: sin admin configurado, la app funciona como siempre, sin inicio de sesión y con una sola biblioteca. */
/** `administra`: el nombre del admin, para decir quién configura lo que es de toda la instalación. Solo con sesión. */
export type Sesion = { modo: "abierto" } | { modo: "cuentas"; persona: Persona | null; administra?: string };

export const Usuario = z.string().trim().toLowerCase()
  .regex(/^[a-z0-9-]{2,30}$/, "El usuario lleva de 2 a 30 letras minúsculas, números o guiones.");
export const Contrasena = z.string().min(8, "La contraseña necesita al menos 8 caracteres.").max(200, "La contraseña puede tener hasta 200 caracteres.");
export const Nombre = z.string().trim().min(1, "Ponle un nombre.").max(40, "El nombre puede tener hasta 40 letras.");

export const Ingreso = z.object({ usuario: z.string().trim().toLowerCase().max(30), contrasena: z.string().max(200) });
export const NuevaPersona = z.object({ nombre: Nombre, usuario: Usuario });
/** `actual` solo falta cuando se entró con una contraseña temporal. */
export const CambioContrasena = z.object({ actual: z.string().max(200).optional(), nueva: Contrasena });
