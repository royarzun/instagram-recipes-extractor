import type { Clip, Receta } from "./receta.ts";

export interface Momento { video: number; segundo: number }

/** Nombre del archivo con la foto de un instante del video, en décimas de segundo: "01-123.jpg". */
export const nombreFoto = ({ video, segundo }: Momento) => `${String(video).padStart(2, "0")}-${Math.round(segundo * 10)}.jpg`;

export const mitadDe = (c: Clip): Momento => ({ video: c.video, segundo: (c.inicio + c.fin) / 2 });

/** Si nadie eligió una foto, sirve el final del último paso: suele mostrar el plato listo, y sin el título encima. */
export function portadaDe(r: Pick<Receta, "portada" | "pasos">): Momento | null {
  if (r.portada) return r.portada;
  const c = r.pasos.findLast((p) => p.clip)?.clip;
  return c ? { video: c.video, segundo: Math.max(c.inicio, c.fin - 0.2) } : null;
}
