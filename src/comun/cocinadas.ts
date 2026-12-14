import { z } from "zod";

/** Una vez que se cocinó la receta. La fecha es un día del calendario de la persona («2026-12-14»), sin hora ni zona. */
export interface Cocinada { id: number; fecha: string; porciones: number | null; nota: string | null }
/** Una fila del historial. `receta` es null si ya no está en la biblioteca: quedan el título y la fecha. */
export interface VezCocinada extends Cocinada { receta: number | null; titulo: string; miniatura: string | null }

const partes = (fecha: string) => fecha.split("-").map(Number) as [number, number, number];
const dos = (n: number) => String(n).padStart(2, "0");

/** El día según el reloj de quien mira. En UTC, algo cocinado de noche en Chile quedaría con la fecha de mañana. */
export const diaLocal = (d = new Date()) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;

const existe = (fecha: string) => {
  const [a, m, d] = partes(fecha), f = new Date(Date.UTC(a, m - 1, d));
  return f.getUTCMonth() === m - 1 && f.getUTCDate() === d;
};
/** El servidor puede estar en otra zona que el teléfono: solo es futuro lo que todavía no empieza en ningún lugar del mundo (UTC+14). */
const esFuturo = (fecha: string) => fecha > new Date(Date.now() + 14 * 3_600_000).toISOString().slice(0, 10);

export const DatosCocinada = z.object({
  fecha: z.string().regex(/^\d{4}-\d\d-\d\d$/, "La fecha no es válida.").refine(existe, "La fecha no es válida.").refine((f) => !esFuturo(f), "La fecha no puede ser futura."),
  porciones: z.number().positive().max(999).nullable(),
  nota: z.string().trim().max(500, "La nota puede tener hasta 500 letras.").nullable().transform((n) => n || null),
});
export type DatosCocinada = z.infer<typeof DatosCocinada>;

/** «hoy», «ayer», «el 3 de marzo» o, si es de otro año, «el 3 de marzo de 2025». */
export function textoFecha(fecha: string, hoy = diaLocal()): string {
  const [a, m, d] = partes(hoy);
  if (fecha === hoy) return "hoy";
  if (fecha === diaLocal(new Date(a, m - 1, d - 1))) return "ayer";
  const [anio, mes, dia] = partes(fecha);
  return "el " + new Intl.DateTimeFormat("es", { day: "numeric", month: "long", ...(anio !== a && { year: "numeric" }) }).format(new Date(anio, mes - 1, dia));
}

/** Lo mismo, para encabezar: «Hoy», «3 de marzo». */
export const tituloFecha = (fecha: string, hoy = diaLocal()) => textoFecha(fecha, hoy).replace(/^el /, "").replace(/^./, (l) => l.toUpperCase());

export const textoPorciones = (n: number) => `${String(n).replace(".", ",")} ${n === 1 ? "porción" : "porciones"}`;

/** Junta lo que se cocinó el mismo día. Conserva el orden en que llega. */
export function porDia<T extends Pick<Cocinada, "fecha">>(veces: T[]): { fecha: string; veces: T[] }[] {
  const dias = new Map<string, T[]>();
  for (const v of veces) dias.set(v.fecha, [...(dias.get(v.fecha) ?? []), v]);
  return [...dias].map(([fecha, veces]) => ({ fecha, veces }));
}

/** «Cocinada ayer» o «Cocinada 3 veces, la última el 3 de marzo». Llegan de la más nueva a la más antigua. */
export function resumenCocinadas(veces: Pick<Cocinada, "fecha">[], hoy = diaLocal()): string | null {
  if (!veces.length) return null;
  const ultima = textoFecha(veces[0]!.fecha, hoy);
  return veces.length === 1 ? `Cocinada ${ultima}` : `Cocinada ${veces.length} veces, la última ${ultima}`;
}
