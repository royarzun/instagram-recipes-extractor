/** En qué paso quedó cada receta, para ofrecer seguir ahí aunque el teléfono haya cerrado la página. */
export type Progreso = { paso: number; porciones: number | null };
const VIGENCIA = 12 * 3600_000;
const clave = (id: string) => `cocinando:${id}`;

export function progresoDe(id: string): Progreso | null {
  try {
    const p = JSON.parse(localStorage.getItem(clave(id)) ?? "null") as (Progreso & { cuando: number }) | null;
    return p && Date.now() - p.cuando < VIGENCIA ? p : null;
  } catch { return null; }
}

/** En el paso 1 no hay nada que retomar: se borra lo anterior. */
export function guardarProgreso(id: string, p: Progreso) {
  if (p.paso <= 1) return olvidarProgreso(id);
  try { localStorage.setItem(clave(id), JSON.stringify({ ...p, cuando: Date.now() })); } catch { /* sin almacenamiento, no se recuerda */ }
}

export function olvidarProgreso(id: string) {
  try { localStorage.removeItem(clave(id)); } catch { /* sin almacenamiento, no hay qué borrar */ }
}
