import { vigente, type Guardado, type Progreso } from "../comun/progreso.ts";

const clave = (id: string) => `cocinando:${id}`;

/** Dónde quedó cada receta, con sus temporizadores, aunque el teléfono haya cerrado la página. */
export function progresoDe(id: string): Progreso | null {
  try { return vigente(JSON.parse(localStorage.getItem(clave(id)) ?? "null") as Guardado | null, Date.now()); } catch { return null; }
}

/** En el paso 1 y sin temporizadores no hay nada que retomar: se borra lo anterior. */
export function guardarProgreso(id: string, p: Progreso) {
  if (p.paso <= 1 && !p.relojes.length) return olvidarProgreso(id);
  try { localStorage.setItem(clave(id), JSON.stringify({ ...p, cuando: Date.now() } satisfies Guardado)); } catch { /* sin almacenamiento, no se recuerda */ }
}

export function olvidarProgreso(id: string) {
  try { localStorage.removeItem(clave(id)); } catch { /* sin almacenamiento, no hay qué borrar */ }
}
