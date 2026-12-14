/** Un temporizador guarda a qué hora termina, así que sigue valiendo aunque la página se cierre. */
export type Temporizador = { id: number; paso: number; segundos: number; fin: number };
/** Hasta dónde llegó la persona cocinando una receta. `paso` parte en 1; el de los temporizadores, en 0. */
export type Progreso = { paso: number; porciones: number | null; relojes: Temporizador[] };
export type Guardado = Progreso & { cuando: number };

export const VIGENCIA = 12 * 3600_000;

/** Lo guardado, si todavía sirve: vence a las 12 horas, pero un temporizador largo vale hasta 12 horas después de terminar. */
export function vigente(g: Partial<Guardado> | null, ahora: number): Progreso | null {
  if (!g?.paso || !g.cuando) return null;
  const relojes = (g.relojes ?? []).filter((t) => ahora - t.fin < VIGENCIA);
  return relojes.length || ahora - g.cuando < VIGENCIA ? { paso: g.paso, porciones: g.porciones ?? null, relojes } : null;
}

/** "5", "5 y 7", "5, 7 y 9": los pasos de estos temporizadores, sin repetir. */
export function pasosDe(relojes: Temporizador[]): { texto: string; varios: boolean } {
  const pasos = [...new Set(relojes.map((t) => t.paso + 1))].sort((a, b) => a - b);
  return { texto: pasos.length > 1 ? `${pasos.slice(0, -1).join(", ")} y ${pasos.at(-1)}` : String(pasos[0] ?? ""), varios: pasos.length > 1 };
}
