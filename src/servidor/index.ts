import path from "node:path";
import { serve } from "@hono/node-server";
import { Usuario } from "../comun/cuentas.ts";
import { crearAcceso } from "./acceso.ts";
import { Almacen } from "./almacen.ts";
import { Bibliotecas } from "./bibliotecas.ts";
import { Cola } from "./cola.ts";
import { ADMIN, DATOS, HOST, PUERTO, RAIZ } from "./config.ts";
import { Cuentas } from "./cuentas.ts";
import { cargarProveedores } from "./llm/index.ts";
import { crearRutas } from "./rutas.ts";

const proveedores = await cargarProveedores();
const web = path.join(RAIZ, "dist");

// El LLM es de toda la instalación: se guarda en la biblioteca principal, que se abre primero.
let ajustes: Almacen | null = null;
function elegido() {
  const guardado = proveedores.find((p) => p.id === ajustes!.ajuste("proveedor"));
  const proveedor = guardado ?? proveedores[0];
  if (!proveedor) throw new Error("No hay ningún LLM configurado. Agrega una API key en el archivo .env y reinicia.");
  const modelo = (guardado && ajustes!.ajuste("modelo")) || proveedor.modeloPorDefecto;
  if (!modelo) throw new Error(`Elige un modelo de ${proveedor.nombre} en Ajustes.`);
  return { proveedor, modelo };
}
const bibliotecas = new Bibliotecas(DATOS, (carpeta) => {
  const almacen = new Almacen(path.join(carpeta, "recetas.db"));
  ajustes ??= almacen;
  const videos = path.join(carpeta, "videos");
  const cola = new Cola(almacen, videos, elegido);
  return { almacen, cola, app: crearRutas({ almacen, cola, proveedores, videos, web, ajustes }) };
});
bibliotecas.principal();

const cuentas = new Cuentas(path.join(DATOS, "cuentas.db"));
const avisos: string[] = [];
if (ADMIN) {
  const usuario = Usuario.safeParse(ADMIN.usuario);
  if (!usuario.success) { console.error(`RECETAS_ADMIN_USUARIO no sirve: ${usuario.error.issues[0]!.message}`); process.exit(1); }
  const hecho = cuentas.sincronizarAdmin(usuario.data, ADMIN.contrasena);
  if (hecho !== "igual") avisos.push(`Cuenta de admin ${hecho === "creado" ? "creada" : "actualizada"}: ${usuario.data}.`);
  if (ADMIN.antigua) avisos.push("Aviso: RECETAS_CONTRASENA es de una versión anterior. Entra con el usuario «admin», o define RECETAS_ADMIN_USUARIO y RECETAS_ADMIN_CONTRASENA en .env.");
} else {
  if (process.env.RECETAS_ADMIN_USUARIO) avisos.push("Aviso: falta RECETAS_ADMIN_CONTRASENA. Sin ella, la app funciona sin inicio de sesión.");
  if (cuentas.hayPersonas()) avisos.push("Aviso: hay cuentas creadas, pero falta configurar el admin en .env. Por ahora solo se ve la biblioteca principal, sin inicio de sesión.");
  if (HOST !== "127.0.0.1") avisos.push("Aviso: abierta a la red y sin inicio de sesión. Define RECETAS_ADMIN_USUARIO y RECETAS_ADMIN_CONTRASENA en .env.");
}
// Lo que quedó pendiente en cualquier biblioteca se retoma al arrancar.
const todas = ADMIN ? cuentas.personas().map((p) => bibliotecas.de(p)) : [bibliotecas.principal()];
const app = crearAcceso({ cuentas: ADMIN ? cuentas : null, bibliotecas });

serve({ fetch: app.fetch, port: PUERTO, hostname: HOST }, () => {
  console.log(`Recetas en http://${HOST === "0.0.0.0" ? "localhost" : HOST}:${PUERTO}`);
  console.log(proveedores.length ? `LLM disponibles: ${proveedores.map((p) => p.nombre).join(", ")}` : "Falta configurar un LLM en .env");
  for (const a of avisos) (a.startsWith("Aviso") ? console.warn : console.log)(a);
  for (const b of new Set(todas)) void b.cola.avisar();
});
