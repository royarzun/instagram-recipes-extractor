import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { RecetaGuardada, Resumen } from "../comun/receta.ts";

/** Lo último que respondió cada ruta, para mostrar algo al tiro mientras llega lo nuevo. */
const cache = new Map<string, unknown>();
export const enCache = <T,>(ruta: string) => (cache.get(ruta) as T | undefined) ?? null;

/** Crear un tablero, guardar un post en tableros, anotar que se cocinó, calcular la nutrición o marcar lo comprado no cambia el resto de las recetas: se parcha el caché en vez de vaciarlo, para que Inicio no vuelva a cargar. */
function parchar(ruta: string, metodo: string, cuerpo: unknown, datos: unknown) {
  const deReceta = /^(\/recetas\/\d+)\/(?:cocinadas|nutricion|compra)\b/.exec(ruta)?.[1];
  if (deReceta) {
    const { id, cocinadas } = datos as RecetaGuardada, todas = enCache<Resumen[]>("/recetas");
    cache.set(deReceta, datos);
    cache.delete("/compras");
    if (todas) cache.set("/recetas", todas.map((r) => (r.id === id ? { ...r, cocinada: cocinadas[0]?.fecha ?? null } : r)));
    return true;
  }
  if (ruta === "/compras") {
    for (const clave of cache.keys()) if (/^\/recetas\/\d+$/.test(clave)) cache.delete(clave);
    cache.set(ruta, datos);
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
  // La sesión venció o la cerraron desde otro lado (cambio o restablecimiento de contraseña): se vuelve a la landing.
  if (r.status === 401 && ruta !== "/sesion") dispatchEvent(new Event("sesion-terminada"));
  if (!r.ok) throw new Error(datos?.error ?? `Error ${r.status}`);
  if (metodo === "GET") cache.set(ruta, datos); else if (!parchar(ruta, metodo, cuerpo, datos)) cache.clear();
  return datos as T;
}

/** Lo guardado es de quien entró: al entrar o salir se borra, para que otra persona en el mismo teléfono no lo vea. */
export async function olvidarTodo() {
  cache.clear();
  // Sin HTTPS no existe `caches`.
  await globalThis.caches?.delete("datos").catch(() => false);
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

/**
 * Para marcar casillas: el cambio se ve de inmediato y se guarda después, de a uno y en orden, para que tocar rápido no los cruce.
 * Al terminar queda lo último que confirmó el servidor; si algo falló, eso devuelve la casilla a como estaba.
 */
export function useAlTiro<T>(datos: T | null, setDatos: Dispatch<SetStateAction<T | null>>) {
  const [error, setError] = useState<string | null>(null);
  const cola = useRef<Promise<void>>(Promise.resolve()), pendientes = useRef(0), confirmado = useRef<T | null>(null);
  const alTiro = (cambio: (d: T) => T, guardar: () => Promise<T>) => {
    if (!pendientes.current++) { confirmado.current = datos; setError(null); }
    setDatos((d) => d && cambio(d));
    return cola.current = cola.current.then(async () => {
      try { confirmado.current = await guardar(); } catch (e) { setError("No se guardó el cambio. " + mensajeDe(e)); }
      finally { if (!--pendientes.current) setDatos(confirmado.current); }
    });
  };
  const olvidarError = useCallback(() => setError(null), []);
  return { error, alTiro, olvidarError };
}
