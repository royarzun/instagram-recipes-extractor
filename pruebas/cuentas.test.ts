import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import type { Persona, PersonaListada } from "../src/comun/cuentas.ts";
import { crearAcceso } from "../src/servidor/acceso.ts";
import { Almacen } from "../src/servidor/almacen.ts";
import { Bibliotecas } from "../src/servidor/bibliotecas.ts";
import { Cola } from "../src/servidor/cola.ts";
import { Cuentas, IngresoFallido, UsuarioRepetido } from "../src/servidor/cuentas.ts";
import { crearRutas } from "../src/servidor/rutas.ts";
import { proveedorFalso } from "./ayuda.ts";

const tmp = mkdtempSync(path.join(os.tmpdir(), "cuentas-"));
after(() => rmSync(tmp, { recursive: true, force: true }));
const DIA = 86_400_000;

function reloj() {
  const r = { ahora: Date.UTC(2026, 11, 15) };
  return Object.assign(r, { fn: () => r.ahora });
}

test("el admin queda como dice el .env, y si cambia su contraseña se cierran sus sesiones", () => {
  const c = new Cuentas(":memory:");
  assert.equal(c.sincronizarAdmin("ricardo", "una-larga"), "creado");
  assert.equal(c.sincronizarAdmin("ricardo", "una-larga"), "igual");
  const { token } = c.entrar("ricardo", "una-larga");
  assert.equal(c.sesion(token)?.admin, true);
  assert.equal(c.sincronizarAdmin("ricardo", "otra-larga"), "actualizado");
  assert.equal(c.sesion(token), null);
  assert.throws(() => c.entrar("ricardo", "una-larga"), IngresoFallido);
  assert.equal(c.sincronizarAdmin("rico", "otra-larga"), "actualizado");
  assert.equal(c.entrar("rico", "otra-larga").persona.nombre, "Rico");
  c.crearPersona("Ana", "ana");
  assert.throws(() => c.sincronizarAdmin("ana", "otra-larga"), /Ya hay una persona/);
});

test("tras 5 fallas seguidas hay que esperar un minuto, aunque después se acierte", () => {
  const r = reloj(), c = new Cuentas(":memory:", r.fn);
  c.sincronizarAdmin("ricardo", "una-larga");
  for (let i = 0; i < 5; i++) assert.throws(() => c.entrar("ricardo", "mala"), (e: IngresoFallido) => !e.bloqueado);
  assert.throws(() => c.entrar("ricardo", "una-larga"), (e: IngresoFallido) => e.bloqueado);
  r.ahora += 61_000;
  assert.ok(c.entrar("ricardo", "una-larga").token);
  // Un usuario que no existe responde igual que una contraseña mala.
  assert.throws(() => c.entrar("nadie", "x"), /Usuario o contraseña incorrectos/);
});

test("la sesión vence a los 30 días sin usarse, y usarla la renueva", () => {
  const r = reloj(), c = new Cuentas(":memory:", r.fn);
  c.sincronizarAdmin("ricardo", "una-larga");
  const { token } = c.entrar("ricardo", "una-larga");
  r.ahora += 20 * DIA;
  assert.ok(c.sesion(token));
  r.ahora += 20 * DIA;
  assert.ok(c.sesion(token), "se renovó al usarla el día 20");
  r.ahora += 31 * DIA;
  assert.equal(c.sesion(token), null);
  assert.equal(c.sesion("inventada"), null);
});

test("las personas entran con una contraseña temporal; restablecerla cierra sus sesiones; el admin no se toca", () => {
  const c = new Cuentas(":memory:");
  c.sincronizarAdmin("ricardo", "una-larga");
  const { persona, contrasena } = c.crearPersona("Ana", "ana");
  assert.match(contrasena, /^[a-z]+-[a-z]+-\d{3}$/);
  assert.equal(persona.temporal, true);
  assert.throws(() => c.crearPersona("Otra Ana", "ana"), UsuarioRepetido);
  const { token } = c.entrar("ana", contrasena);
  const nueva = c.restablecer(persona.id)!;
  assert.notEqual(nueva, contrasena);
  assert.equal(c.sesion(token), null);
  const admin = c.personas()[0]!;
  assert.equal(c.restablecer(admin.id), null);
  assert.equal(c.borrarPersona(admin.id), false);
  assert.equal(c.borrarPersona(persona.id), true);
  assert.throws(() => c.entrar("ana", nueva), IngresoFallido);
});

function montar(conCuentas: boolean) {
  const datos = mkdtempSync(path.join(tmp, "datos-"));
  writeFileSync(path.join(datos, "index.html"), "<!doctype html><title>Recetas</title>");
  const { proveedor } = proveedorFalso({});
  const bibliotecas = new Bibliotecas(datos, (carpeta) => {
    const almacen = new Almacen(path.join(carpeta, "recetas.db")), videos = path.join(carpeta, "videos");
    const cola = new Cola(almacen, videos, () => ({ proveedor, modelo: "m" }), { pausaMs: 0 });
    return { almacen, cola, app: crearRutas({ almacen, cola, proveedores: [proveedor], videos, web: datos }) };
  });
  const cuentas = new Cuentas(path.join(datos, "cuentas.db"));
  cuentas.sincronizarAdmin("ricardo", "una-larga");
  const app = crearAcceso({ cuentas: conCuentas ? cuentas : null, bibliotecas });
  const pedir = (ruta: string, cookie = "", method = "GET", cuerpo?: unknown, headers: Record<string, string> = {}) =>
    app.request("http://localhost" + ruta, { method, headers: { host: "localhost", "content-type": "application/json", cookie, ...headers }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  const entrar = async (usuario: string, contrasena: string) => {
    const r = await pedir("/api/sesion", "", "POST", { usuario, contrasena });
    assert.equal(r.status, 200, `entrar como ${usuario}`);
    return r.headers.get("set-cookie")!.split(";")[0]!;
  };
  return { datos, bibliotecas, cuentas, pedir, entrar };
}

test("sin admin configurado todo funciona como antes, sin sesión", async () => {
  const { pedir } = montar(false);
  assert.deepEqual(await (await pedir("/api/sesion")).json(), { modo: "abierto" });
  assert.equal((await pedir("/api/recetas")).status, 200);
  assert.equal((await pedir("/api/sesion", "", "POST", { usuario: "ricardo", contrasena: "una-larga" })).status, 404);
});

test("sin sesión solo se ve la página; con sesión, cada uno su biblioteca", async () => {
  const { pedir, entrar, bibliotecas, cuentas, datos } = montar(true);
  assert.equal((await pedir("/api/recetas")).status, 401);
  assert.equal((await pedir("/archivos/AAAAA/01.mp4")).status, 401);
  assert.equal((await pedir("/")).status, 200);
  assert.equal((await pedir("/receta/3")).status, 200);
  assert.deepEqual(await (await pedir("/api/sesion")).json(), { modo: "cuentas", persona: null });
  assert.equal((await pedir("/api/sesion", "", "POST", { usuario: "ricardo", contrasena: "mala" })).status, 401);

  const r = await pedir("/api/sesion", "", "POST", { usuario: "Ricardo ", contrasena: "una-larga" }, { "x-forwarded-proto": "https" });
  assert.match(r.headers.get("set-cookie")!, /HttpOnly/);
  assert.match(r.headers.get("set-cookie")!, /SameSite=Lax/);
  assert.match(r.headers.get("set-cookie")!, /Secure/);
  const admin = await entrar("ricardo", "una-larga");
  assert.doesNotMatch((await pedir("/api/sesion", "", "POST", { usuario: "ricardo", contrasena: "una-larga" })).headers.get("set-cookie")!, /Secure/);
  assert.equal(((await (await pedir("/api/sesion", admin)).json()) as { persona: Persona }).persona.usuario, "ricardo");

  // El admin crea a Ana; ella entra y primero tiene que cambiar la contraseña.
  const creada = await (await pedir("/api/personas", admin, "POST", { nombre: "Ana", usuario: "ana" })).json() as { persona: Persona; contrasena: string };
  assert.equal((await pedir("/api/personas", admin, "POST", { nombre: "Otra", usuario: "ana" })).status, 409);
  assert.equal(((await (await pedir("/api/personas", admin, "POST", { nombre: "X", usuario: "No Vale" })).json()) as { error: string }).error, "El usuario lleva de 2 a 30 letras minúsculas, números o guiones.");
  let ana = await entrar("ana", creada.contrasena);
  assert.equal((await pedir("/api/recetas", ana)).status, 403);
  assert.equal((await pedir("/api/sesion/contrasena", ana, "PUT", { nueva: "corta" })).status, 400);
  assert.equal(((await (await pedir("/api/sesion/contrasena", ana, "PUT", { nueva: "albahaca22" })).json()) as Persona).temporal, false);
  assert.equal((await pedir("/api/recetas", ana)).status, 200);

  // Lo de uno no aparece en lo del otro.
  bibliotecas.principal().almacen.agregarPost({ codigo: "AAAAA", url: null, conVideo: false, texto: "x" });
  assert.equal(((await (await pedir("/api/posts", admin)).json()) as unknown[]).length, 1);
  assert.equal(((await (await pedir("/api/posts", ana)).json()) as unknown[]).length, 0);
  assert.ok(existsSync(path.join(datos, "personas", String(creada.persona.id), "recetas.db")));

  // Lo que es solo del admin.
  assert.equal((await pedir("/api/personas", ana)).status, 403);
  assert.equal((await pedir("/api/ajustes", ana, "PUT", { proveedor: "falso", modelo: "m" })).status, 403);
  assert.equal((await pedir("/api/ajustes", admin, "PUT", { proveedor: "falso", modelo: "m" })).status, 200);
  assert.equal((await pedir("/api/sesion/contrasena", admin, "PUT", { nueva: "otra-larga" })).status, 409);
  const lista = await (await pedir("/api/personas", admin)).json() as PersonaListada[];
  assert.deepEqual(lista.map((p) => [p.usuario, p.admin, p.recetas]), [["ricardo", true, 0], ["ana", false, 0]]);

  // Cambiar la contraseña pide la actual y cierra las otras sesiones.
  const otraAna = await entrar("ana", "albahaca22");
  assert.equal((await pedir("/api/sesion/contrasena", ana, "PUT", { actual: "mala", nueva: "pimienta33" })).status, 400);
  assert.equal((await pedir("/api/sesion/contrasena", ana, "PUT", { actual: "albahaca22", nueva: "pimienta33" })).status, 200);
  assert.equal((await pedir("/api/recetas", otraAna)).status, 401);
  assert.equal((await pedir("/api/recetas", ana)).status, 200);

  // Restablecer la cierra; eliminar borra su carpeta.
  const { contrasena } = await (await pedir(`/api/personas/${creada.persona.id}/restablecer`, admin, "POST")).json() as { contrasena: string };
  assert.equal((await pedir("/api/recetas", ana)).status, 401);
  ana = await entrar("ana", contrasena);
  assert.equal((await pedir(`/api/personas/${lista[0]!.id}`, admin, "DELETE")).status, 409);
  assert.equal((await pedir(`/api/personas/${creada.persona.id}`, admin, "DELETE")).status, 200);
  assert.equal((await pedir("/api/recetas", ana)).status, 401);
  assert.ok(!existsSync(path.join(datos, "personas", String(creada.persona.id))));
  assert.equal(cuentas.personas().length, 1);

  // Salir cierra la sesión.
  assert.equal((await pedir("/api/sesion", admin, "DELETE")).status, 200);
  assert.equal((await pedir("/api/recetas", admin)).status, 401);
  // Otra página no puede iniciar sesión por ti.
  assert.equal((await pedir("/api/sesion", "", "POST", { usuario: "ricardo", contrasena: "una-larga" }, { origin: "https://malo.example" })).status, 403);
});
