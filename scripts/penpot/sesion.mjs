// Cuentas de la app de demostración para las capturas. Son solo para la biblioteca de demostración en el puerto 3299:
// la app se levanta con RECETAS_ADMIN_USUARIO=demo y RECETAS_ADMIN_CONTRASENA=demo-recetas (ver README.md de esta carpeta).
export const BASE = "http://127.0.0.1:3299/";
export const ADMIN = { usuario: "demo", contrasena: "demo-recetas" };

/** Inicia sesión en el contexto: sus páginas quedan con la cookie. */
export async function entrar(ctx, cuenta = ADMIN) {
  const r = await ctx.request.post(BASE + "api/sesion", { data: cuenta });
  if (!r.ok()) throw new Error(`No se pudo entrar como ${cuenta.usuario}: ${r.status()}. ¿La app corre con la cuenta de demostración?`);
}

/** Deja a «Ana» con una contraseña temporal recién dada (la crea si no existe) y la devuelve. Necesita un contexto con sesión de admin. */
export async function anaTemporal(ctx) {
  const personas = await (await ctx.request.get(BASE + "api/personas")).json();
  const ana = personas.find((p) => p.usuario === "ana");
  const r = ana ? await ctx.request.post(`${BASE}api/personas/${ana.id}/restablecer`)
    : await ctx.request.post(BASE + "api/personas", { data: { nombre: "Ana", usuario: "ana" } });
  return (await r.json()).contrasena;
}

/** Deja a Ana con sesión en `ctxAna` y una contraseña propia, como quien ya pasó por «Crea tu contraseña». */
export async function entrarComoAna(ctxAdmin, ctxAna) {
  await entrar(ctxAna, { usuario: "ana", contrasena: await anaTemporal(ctxAdmin) });
  const r = await ctxAna.request.put(BASE + "api/sesion/contrasena", { data: { nueva: "ana-demo-recetas" } });
  if (!r.ok()) throw new Error(`Ana no pudo crear su contraseña: ${r.status()}`);
}
