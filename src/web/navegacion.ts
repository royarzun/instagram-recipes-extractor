/**
 * Cada pantalla es una entrada del historial. La entrada recuerda desde qué ruta se llegó y qué lugar ocupa:
 * lo primero dice a dónde vuelve «Volver»; lo segundo, cómo deshacer un «atrás» si la persona decide quedarse.
 */
type Lugar = { indice: number; desde: string | null; encima?: boolean };
const lugar = () => history.state as Lugar | null;
const anotar = (l: Lugar) => history.replaceState(l, "");

export const rutaActual = () => location.hash.slice(1) || "/";
/** La pantalla desde la que se llegó a la actual (`null` si se entró directo por un enlace). */
export const rutaPrevia = () => lugar()?.desde ?? null;

if (!lugar()) anotar({ indice: 0, desde: null });
// Se recargó con una hoja abierta: la hoja ya no está, y su entrada sobra.
if (lugar()!.encima) history.back();
let indice = lugar()!.indice;
let actual = rutaActual();
let guardia: (() => boolean) | null = null;

/** Hace la pregunta de `cuidarSalida`, si hay una. Si la persona acepta, no se le vuelve a preguntar. */
export function puedeSalir() {
  if (guardia && !guardia()) return false;
  guardia = null;
  return true;
}

/** Pregunta antes de dejar la pantalla, sea con un botón, con «atrás» o cerrando la página. Devuelve cómo dejar de preguntar. */
export function cuidarSalida(pregunta: string) {
  const propia = () => confirm(pregunta);
  const cerrar = (e: BeforeUnloadEvent) => e.preventDefault();
  guardia = propia;
  addEventListener("beforeunload", cerrar);
  return () => { if (guardia === propia) guardia = null; removeEventListener("beforeunload", cerrar); };
}

/**
 * Se llama cuando ya cambió la dirección. Devuelve la ruta que se dejó, o `null` si no hay pantalla nueva que mostrar:
 * es la misma ruta, o la persona prefirió quedarse (entonces la dirección vuelve sola).
 */
export function llegar(): string | null {
  const nuevo = lugar()?.indice ?? indice + 1, nueva = rutaActual(), anterior = actual;
  if (nueva !== anterior && !puedeSalir()) { history.go(indice - nuevo); return null; }
  if (!lugar()) anotar({ indice: nuevo, desde: anterior });
  indice = nuevo;
  actual = nueva;
  return nueva === anterior ? null : anterior;
}

/** Anota en la dirección algo que cambió dentro de la misma pantalla, sin sumar una entrada al historial. */
export function precisarRuta(ruta: string) {
  if (ruta === actual) return;
  history.replaceState(lugar(), "", "#" + ruta);
  actual = ruta;
}

/** Vuelve a `ruta`: retrocede si se llegó desde ahí; si no, la pone en lugar de la actual para no dejar una entrada repetida. */
export function volverA(ruta: string) {
  if (rutaPrevia() === ruta) return history.back();
  if (!puedeSalir()) return;
  history.replaceState(lugar(), "", "#" + ruta);
  dispatchEvent(new HashChangeEvent("hashchange"));
}

/** Hace que «atrás» cierre lo que se abrió encima de la pantalla, en vez de dejarla. Se llama al abrir; devuelve qué hacer si se cierra de otra forma. */
export function encima(cerrar: () => void) {
  history.pushState({ ...lugar()!, encima: true }, "");
  const atras = () => { removeEventListener("popstate", atras); cerrar(); };
  addEventListener("popstate", atras);
  return () => { removeEventListener("popstate", atras); if (lugar()?.encima) history.back(); };
}
