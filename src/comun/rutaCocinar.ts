export type RutaReceta = { id: string; cocinando: boolean; porciones: number | null; paso: number };

/** `/receta/11/cocinar/4/paso/7`. Las porciones van solo si se cambiaron, y el paso solo si no es el primero. */
export const rutaCocinar = (id: string, porciones: number | null, paso = 1) =>
  `/receta/${id}/cocinar${porciones ? `/${porciones}` : ""}${paso > 1 ? `/paso/${paso}` : ""}`;

/** Lee `/receta/11` y sus rutas de cocinar. `null` si es otra pantalla. */
export function leerRutaReceta(ruta: string): RutaReceta | null {
  const m = /^\/receta\/(\d+)(\/cocinar(?:\/(\d+(?:\.\d+)?))?(?:\/paso\/(\d+))?)?$/.exec(ruta);
  return m && { id: m[1]!, cocinando: !!m[2], porciones: Number(m[3]) || null, paso: Number(m[4]) || 1 };
}
