import { z } from "zod";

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

export interface RecetaGuardada { id: number; editada: boolean; datos: Receta; post: Post }

/** Versión corta para la biblioteca. */
export interface Resumen {
  id: number; codigo: string; titulo: string; clase: Receta["clase"]; tipo_plato: string; ingrediente_principal: string;
  dieta: string[]; minutos: number | null; miniatura: string | null; autor: string | null; busqueda: string;
}
