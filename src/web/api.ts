import { useCallback, useEffect, useState } from "react";
import type { RecetaGuardada, Resumen } from "../comun/receta.ts";

/** Lo último que respondió cada ruta, para mostrar algo al tiro mientras llega lo nuevo. */
const cache = new Map<string, unknown>();
export const enCache = <T,>(ruta: string) => (cache.get(ruta) as T | undefined) ?? null;

/** Crear un tablero, guardar un post en tableros, anotar que se cocinó o calcular la nutrición no cambia el resto de las recetas: se parcha el caché en vez de vaciarlo, para que Inicio no vuelva a cargar. */
function parchar(ruta: string, metodo: string, cuerpo: unknown, datos: unknown) {
  const deReceta = /^(\/recetas\/\d+)\/(?:cocinadas|nutricion)\b/.exec(ruta)?.[1];
  if (deReceta) {
    const { id, cocinadas } = datos as RecetaGuardada, todas = enCache<Resumen[]>("/recetas");
    cache.set(deReceta, datos);
    if (todas) cache.set("/recetas", todas.map((r) => (r.id === id ? { ...r, cocinada: cocinadas[0]?.fecha ?? null } : r)));
    return true;
  }
  if (metodo === "POST" && ruta === "/tableros") { cache.delete("/tableros"); return true; }
  const codigo = metodo === "PUT" ? /^\/posts\/([^/]+)\/tableros$/.exec(ruta)?.[1] : undefined;
  if (!codigo) return false;
  const { tableros } = cuerpo as { tableros: number[] };
  for (const [clave, v] of cache) {
    if (clave === "/recetas") cache.set(clave, (v as Resumen[]).map((r) => (r.codigo === codigo ? { ...r, tableros } : r)));
    else if (/^\/recetas\/\d+$/.test(clave) && (v as RecetaGuardada).post.codigo === codigo) cache.set(clave, { ...(v as RecetaGuardada), tableros });
  }
  return true;
}

export async function api<T>(ruta: string, metodo = "GET", cuerpo?: unknown): Promise<T> {
  const esForm = cuerpo instanceof FormData;
  const r = await fetch("/api" + ruta, {
    method: metodo,
    headers: cuerpo && !esForm ? { "content-type": "application/json" } : undefined,
    body: esForm ? cuerpo : cuerpo ? JSON.stringify(cuerpo) : undefined,
  }).catch(() => { throw new Error("No hay conexión con el servidor. Revisa que siga encendido."); });
  const datos = await r.json().catch(() => null);
  if (!r.ok) throw new Error(datos?.error ?? `Error ${r.status}`);
  if (metodo === "GET") cache.set(ruta, datos); else if (!parchar(ruta, metodo, cuerpo, datos)) cache.clear();
  return datos as T;
}

export const mensajeDe = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Carga una ruta y permite recargarla. Conserva los datos anteriores mientras tanto. */
export function useApi<T>(ruta: string) {
  const [datos, setDatos] = useState<T | null>(() => enCache<T>(ruta));
  const [error, setError] = useState<string | null>(null);
  const recargar = useCallback(async () => {
    try { setDatos(await api<T>(ruta)); setError(null); } catch (e) { setError(mensajeDe(e)); }
  }, [ruta]);
  useEffect(() => { void recargar(); }, [recargar]);
  return { datos, setDatos, error, recargar };
}
