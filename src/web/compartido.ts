/**
 * Lo que llega al compartir un post desde Instagram, TikTok o YouTube con la app instalada (Android): el sistema abre `/?text=…&url=…`.
 * Se pasa a Agregar y se deja la dirección limpia. Debe cargarse antes que `navegacion.ts`, que lee la ruta al empezar.
 */
let compartido: string | null = null;

const p = new URLSearchParams(location.search);
if (["title", "text", "url"].some((k) => p.has(k))) {
  // Instagram pone el enlace en `text`; otras apps lo ponen en `url`. Se juntan sin repetir.
  const partes = [p.get("text"), p.get("url")].map((s) => s?.trim()).filter((s): s is string => !!s);
  compartido = [...new Set(partes)].join("\n") || p.get("title")?.trim() || null;
  history.replaceState(history.state, "", "/#/agregar");
}

/** Devuelve lo compartido una sola vez, para no rellenar de nuevo el formulario al volver a Agregar. */
export function tomarCompartido() {
  const c = compartido;
  compartido = null;
  return c;
}
