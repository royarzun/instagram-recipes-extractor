import { z } from "zod";
import type { Cocinada } from "./cocinadas.ts";
import type { Compra } from "./compras.ts";
import type { Nutricion } from "./nutricion.ts";

export const TIPOS_PLATO = ["desayuno", "entrada", "plato principal", "ensalada", "sopa", "acompañamiento", "pan y masas",
  "postre", "snack", "salsa", "bebida", "otro"] as const;
export const CLASES = ["receta", "incompleta", "no_receta"] as const;
export const DIFICULTADES = ["fácil", "media", "difícil"] as const;

const numeroEstimable = z.object({ valor: z.number().nullable(), estimado: z.boolean() });

const Ingrediente = z.object({
  grupo: z.string().nullable(),
  nombre: z.string(),
  cantidad: z.number().nullable(),
  unidad: z.string().nullable(),
  nota: z.string().nullable(),
  estimado: z.boolean(),
});

const pasoBase = { texto: z.string(), estimado: z.boolean(), ingredientes: z.array(z.number()) };

const recetaBase = {
  titulo: z.string(),
  clase: z.enum(CLASES),
  falta: z.string().nullable(),
  porciones: numeroEstimable,
  minutos: numeroEstimable,
  dificultad: z.enum(DIFICULTADES),
  tipo_plato: z.enum(TIPOS_PLATO),
  ingrediente_principal: z.string(),
  dieta: z.array(z.string()),
  ingredientes: z.array(Ingrediente),
};

/** Lo que responde el LLM: los pasos apuntan a números de captura. */
export const RespuestaIA = z.object({
  recetas: z.array(z.object({
    ...recetaBase,
    pasos: z.array(z.object({
      ...pasoBase, video: z.number().nullable(), desde: z.number().nullable(), hasta: z.number().nullable(),
    })),
  })),
});

/** Lo que se guarda y se edita: los pasos apuntan a segundos del video. */
export const Receta = z.object({
  ...recetaBase,
  /** Momento del video elegido como foto. Sin esto se usa el final del último paso. */
  portada: z.object({ video: z.number().int().min(1).max(99), segundo: z.number().min(0).max(9999) }).nullable().optional(),
  pasos: z.array(z.object({
    ...pasoBase,
    clip: z.object({ video: z.number().int().min(1), inicio: z.number().min(0), fin: z.number().min(0) }).nullable(),
  })),
});

export type RespuestaIA = z.infer<typeof RespuestaIA>;
export type Receta = z.infer<typeof Receta>;
export type Ingrediente = z.infer<typeof Ingrediente>;
export type Paso = Receta["pasos"][number];
export type Clip = NonNullable<Paso["clip"]>;

export type EstadoPost = "pendiente" | "procesando" | "listo" | "error";

export interface Post {
  codigo: string;
  url: string | null;
  autor: string | null;
  texto: string | null;
  transcripcion: string | null;
  videos: string[];
  miniatura: string | null;
  con_video: boolean;
  estado: EstadoPost;
  /** Motivo del error, o advertencia si quedó listo sin todo lo pedido. */
  mensaje: string | null;
}

/** Lo que el usuario dijo de una receta: si se cocina sin corregir, y qué clips muestran su paso (por número de paso, desde 0). */
export interface Evaluacion { cocinable: boolean | null; clips: Record<number, boolean> }
/** Un cambio parcial: null borra lo marcado. */
export const CambioEvaluacion = z.object({
  cocinable: z.boolean().nullable().optional(),
  clips: z.record(z.string().regex(/^\d{1,3}$/), z.boolean().nullable()).optional(),
});
export type CambioEvaluacion = z.infer<typeof CambioEvaluacion>;

/** Lo medido con un modelo. Las mediciones se conservan aunque se reprocese o se borre el post. */
export interface Calidad { modelo: string | null; recetas: { evaluadas: number; buenas: number }; clips: { evaluados: number; buenos: number } }
/** Criterio para seguir, de docs/diseno.md: 8 de 10, con una muestra mínima, en al menos dos LLM. */
export const META = { proporcion: 0.8, minimo: 10, modelos: 2 } as const;

export interface RecetaGuardada { id: number; editada: boolean; datos: Receta; post: Post; modelo: string | null; evaluacion: Evaluacion; tableros: number[];
  /** De la más nueva a la más antigua. */
  cocinadas: Cocinada[];
  /** null si no se ha calculado, o si después cambiaron los ingredientes. */
  nutricion: Nutricion | null; compra: Compra }

/** Versión corta para la biblioteca. */
export interface Resumen {
  id: number; codigo: string; titulo: string; clase: Receta["clase"]; tipo_plato: string; ingrediente_principal: string;
  dieta: string[]; minutos: number | null; miniatura: string | null; autor: string | null; busqueda: string;
  /** Tableros propios donde está su post. */
  tableros: number[];
  /** Cuándo se agregó el post, en UTC ("2026-12-13 15:04:05"). */
  creado: string;
  /** El último día que se cocinó («2026-12-14»), o null si nunca. */
  cocinada: string | null;
}
