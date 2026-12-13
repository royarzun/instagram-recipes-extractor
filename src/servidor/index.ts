import path from "node:path";
import { serve } from "@hono/node-server";
import { Almacen } from "./almacen.ts";
import { Cola } from "./cola.ts";
import { CONTRASENA, DATOS, HOST, PUERTO, RAIZ } from "./config.ts";
import { cargarProveedores } from "./llm/index.ts";
import { crearRutas } from "./rutas.ts";

const almacen = new Almacen(path.join(DATOS, "recetas.db"));
const proveedores = await cargarProveedores();
const videos = path.join(DATOS, "videos");

function elegido() {
  const guardado = proveedores.find((p) => p.id === almacen.ajuste("proveedor"));
  const proveedor = guardado ?? proveedores[0];
  if (!proveedor) throw new Error("No hay ningún LLM configurado. Agrega una API key en el archivo .env y reinicia.");
  const modelo = (guardado && almacen.ajuste("modelo")) || proveedor.modeloPorDefecto;
  if (!modelo) throw new Error(`Elige un modelo de ${proveedor.nombre} en Ajustes.`);
  return { proveedor, modelo };
}

const cola = new Cola(almacen, videos, elegido);
const app = crearRutas({ almacen, cola, proveedores, videos, web: path.join(RAIZ, "dist"), contrasena: CONTRASENA });

serve({ fetch: app.fetch, port: PUERTO, hostname: HOST }, () => {
  console.log(`Recetas en http://${HOST === "0.0.0.0" ? "localhost" : HOST}:${PUERTO}`);
  console.log(proveedores.length ? `LLM disponibles: ${proveedores.map((p) => p.nombre).join(", ")}` : "Falta configurar un LLM en .env");
  if (HOST !== "127.0.0.1" && !CONTRASENA) console.warn("Aviso: abierta a la red y sin contraseña. Define RECETAS_CONTRASENA en .env.");
  void cola.avisar();
});
