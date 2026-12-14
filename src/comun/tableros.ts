import type { Resumen } from "./receta.ts";

/** Un tablero hecho a mano. Los automáticos no se guardan: se calculan con `tablerosDe`. */
export interface TableroPropio { id: number; nombre: string; creado: string }

export interface TableroVista {
  /** `String(id)` en los propios; `auto:…` en los automáticos. */
  clave: string;
  nombre: string;
  automatico: boolean;
  recetas: Resumen[];
  portada: string | null;
}

const DIAS_RECIENTES = 14;
const MINUTOS_RAPIDAS = 20;

/** SQLite guarda "2026-12-13 15:04:05" en UTC. */
export const fechaDe = (creado: string) => new Date(creado.replace(" ", "T") + "Z");

/** Lo que no es receta solo se ve en «Para revisar». */
export const enInicio = (recetas: Resumen[]) => recetas.filter((r) => r.clase !== "no_receta");

const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function vista(clave: string, nombre: string, automatico: boolean, recetas: Resumen[]): TableroVista {
  return { clave, nombre, automatico, recetas, portada: recetas.find((r) => r.miniatura)?.miniatura ?? null };
}

/**
 * Los propios primero, aunque estén vacíos, y después los automáticos que tengan algo.
 * `recetas` llega de la más nueva a la más antigua, y ese orden se conserva en cada tablero, salvo en «Cocinadas»,
 * que empieza por la última que se cocinó.
 */
export function tablerosDe(recetas: Resumen[], propios: TableroPropio[], ahora = new Date()): TableroVista[] {
  const cocina = enInicio(recetas);
  const limite = ahora.getTime() - DIAS_RECIENTES * 86_400_000;
  const tipos = [...new Set(cocina.map((r) => r.tipo_plato.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));
  // Como en un tablero propio, aquí sí cabe algo que la IA no tomó por receta: alguien dijo que lo cocinó.
  const cocinadas = recetas.filter((r) => r.cocinada).sort((a, b) => b.cocinada!.localeCompare(a.cocinada!));
  const automaticos = [
    vista("auto:recientes", "Recién agregadas", true, cocina.filter((r) => fechaDe(r.creado).getTime() >= limite)),
    vista("auto:rapidas", `Listas en ${MINUTOS_RAPIDAS} min`, true, cocina.filter((r) => r.minutos != null && r.minutos <= MINUTOS_RAPIDAS)),
    // Antes de marcar la primera serían todas, igual que Inicio. Las incompletas ya están en «Para revisar».
    ...(cocinadas.length ? [vista("auto:por-probar", "Por probar", true, recetas.filter((r) => r.clase === "receta" && !r.cocinada))] : []),
    vista("auto:cocinadas", "Cocinadas", true, cocinadas),
    ...tipos.map((t) => vista(`auto:tipo:${t}`, mayuscula(t), true, cocina.filter((r) => r.tipo_plato.trim() === t))),
    ...(propios.length ? [vista("auto:sin-tablero", "Sin tablero", true, cocina.filter((r) => !r.tableros.length))] : []),
    vista("auto:revisar", "Para revisar", true, recetas.filter((r) => r.clase !== "receta")),
  ].filter((t) => t.recetas.length);
  return [...propios.map((p) => vista(String(p.id), p.nombre, false, recetas.filter((r) => r.tableros.includes(p.id)))), ...automaticos];
}
