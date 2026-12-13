import { useCallback, useEffect, useState } from "react";

/** Lo último que respondió cada ruta, para mostrar algo al tiro mientras llega lo nuevo. */
const cache = new Map<string, unknown>();
export const enCache = <T,>(ruta: string) => (cache.get(ruta) as T | undefined) ?? null;

export async function api<T>(ruta: string, metodo = "GET", cuerpo?: unknown): Promise<T> {
  const esForm = cuerpo instanceof FormData;
  const r = await fetch("/api" + ruta, {
    method: metodo,
    headers: cuerpo && !esForm ? { "content-type": "application/json" } : undefined,
    body: esForm ? cuerpo : cuerpo ? JSON.stringify(cuerpo) : undefined,
  }).catch(() => { throw new Error("No hay conexión con el servidor. Revisa que siga encendido."); });
  const datos = await r.json().catch(() => null);
  if (!r.ok) throw new Error(datos?.error ?? `Error ${r.status}`);
  if (metodo === "GET") cache.set(ruta, datos); else cache.clear();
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
