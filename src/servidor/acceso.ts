import { Hono, type Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { z } from "zod";
import { CambioContrasena, Ingreso, NuevaPersona, type Persona, type PersonaListada, type Sesion } from "../comun/cuentas.ts";
import type { Bibliotecas } from "./bibliotecas.ts";
import { DIAS_SESION, IngresoFallido, UsuarioRepetido, type Cuentas } from "./cuentas.ts";
import { alFallar, falla, seguridad } from "./rutas.ts";

const COOKIE = "sesion";

/** Valida con el mensaje del esquema, que está escrito para mostrarse tal cual. */
async function leer<T extends z.ZodType>(c: Context, esquema: T): Promise<z.infer<T>> {
  const r = esquema.safeParse(await c.req.json().catch(() => null));
  if (!r.success) throw falla(400, r.error.issues[0]!.message);
  return r.data;
}

/**
 * Decide quién puede entrar y a qué biblioteca va cada pedido. `cuentas` null: no hay admin configurado, así que todo va a la
 * biblioteca principal sin preguntar, como antes de las cuentas.
 */
export function crearAcceso({ cuentas, bibliotecas }: { cuentas: Cuentas | null; bibliotecas: Bibliotecas }) {
  const app = new Hono<{ Variables: { persona: Persona | null } }>();
  app.onError(alFallar);
  app.use(seguridad);

  // Solo se manda por HTTPS si se entró por HTTPS (Tailscale); por la red de la casa es HTTP y el navegador la descartaría.
  const segura = (c: Context) => new URL(c.req.url).protocol === "https:" || c.req.header("x-forwarded-proto") === "https";
  const token = (c: Context) => getCookie(c, COOKIE);

  app.use(async (c, next) => {
    c.set("persona", cuentas?.sesion(token(c)) ?? null);
    await next();
  });
  const conSesion = (c: Context<{ Variables: { persona: Persona | null } }>) => {
    const p = c.get("persona");
    if (!p) throw falla(401, "Tu sesión terminó. Vuelve a entrar.");
    return p;
  };
  const delAdmin = (c: Context<{ Variables: { persona: Persona | null } }>) => {
    const p = conSesion(c);
    if (!p.admin) throw falla(403, "Solo quien administra la app puede hacer esto.");
    return p;
  };
  const sinCuentas = () => { if (!cuentas) throw falla(404, "Esta instalación no usa cuentas."); return cuentas; };

  app.get("/api/sesion", (c) => {
    const persona = c.get("persona");
    if (!cuentas) return c.json<Sesion>({ modo: "abierto" });
    return c.json<Sesion>(persona ? { modo: "cuentas", persona, administra: cuentas.personas()[0]?.nombre } : { modo: "cuentas", persona: null });
  });

  app.post("/api/sesion", async (c) => {
    const registro = sinCuentas();
    const { usuario, contrasena } = await leer(c, Ingreso);
    try {
      const { token: nuevo, persona } = registro.entrar(usuario, contrasena);
      setCookie(c, COOKIE, nuevo, { httpOnly: true, sameSite: "Lax", path: "/", secure: segura(c), maxAge: DIAS_SESION * 86_400 });
      return c.json(persona);
    } catch (e) {
      if (e instanceof IngresoFallido) throw falla(e.bloqueado ? 429 : 401, e.message);
      throw e;
    }
  });

  app.delete("/api/sesion", (c) => {
    const t = token(c);
    if (cuentas && t) cuentas.salir(t);
    deleteCookie(c, COOKIE, { path: "/", secure: segura(c) });
    return c.json({ ok: true });
  });

  app.put("/api/sesion/contrasena", async (c) => {
    const registro = sinCuentas(), p = conSesion(c);
    if (p.admin) throw falla(409, "Tu contraseña está en el archivo .env. Cámbiala ahí y reinicia la app.");
    const { actual, nueva } = await leer(c, CambioContrasena);
    if (!p.temporal && !registro.confirmar(p.id, actual ?? "")) throw falla(400, "Tu contraseña actual no es esa.");
    registro.cambiarContrasena(p.id, nueva, token(c)!);
    return c.json(registro.persona(p.id));
  });

  app.get("/api/personas", (c) => {
    delAdmin(c);
    return c.json(sinCuentas().personas().map((p): PersonaListada => ({ ...p, recetas: bibliotecas.de(p).almacen.resumenes().length })));
  });
  app.post("/api/personas", async (c) => {
    delAdmin(c);
    const { nombre, usuario } = await leer(c, NuevaPersona);
    try { return c.json(sinCuentas().crearPersona(nombre, usuario)); } catch (e) {
      if (e instanceof UsuarioRepetido) throw falla(409, e.message);
      throw e;
    }
  });
  const otraPersona = (c: Context) => {
    const p = sinCuentas().persona(Number(c.req.param("id")));
    if (!p) throw falla(404, "Esa persona ya no existe.");
    if (p.admin) throw falla(409, "La cuenta del admin se configura en el archivo .env.");
    return p;
  };
  app.post("/api/personas/:id/restablecer", (c) => {
    delAdmin(c);
    const p = otraPersona(c);
    return c.json({ contrasena: sinCuentas().restablecer(p.id) });
  });
  app.delete("/api/personas/:id", async (c) => {
    delAdmin(c);
    const p = otraPersona(c);
    if (bibliotecas.ocupada(p.id)) throw falla(409, `${p.nombre} tiene un post procesándose. Espera a que termine y vuelve a intentarlo.`);
    sinCuentas().borrarPersona(p.id);
    await bibliotecas.borrar(p.id);
    return c.json({ ok: true });
  });

  // Todo lo demás es de una biblioteca: la de quien entró, o la principal si no hay cuentas.
  app.all("*", (c) => {
    const ruta = c.req.path;
    if (!cuentas) return bibliotecas.principal().app.fetch(c.req.raw);
    const p = c.get("persona");
    const privada = ruta.startsWith("/api/") || ruta.startsWith("/archivos/");
    // La página, sus archivos y la landing se sirven sin sesión: es la página la que muestra el inicio de sesión.
    if (!p) { if (privada) throw falla(401, "Tu sesión terminó. Vuelve a entrar."); return bibliotecas.principal().app.fetch(c.req.raw); }
    if (p.temporal && privada) throw falla(403, "Primero crea tu contraseña.");
    if (!p.admin && c.req.method === "PUT" && ruta === "/api/ajustes") throw falla(403, "El LLM lo elige quien administra la app.");
    return bibliotecas.de(p).app.fetch(c.req.raw);
  });
  return app;
}
