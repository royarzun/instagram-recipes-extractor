// Uso: RECETAS_DATOS=/ruta/vacía node scripts/sembrar-prueba.ts
// Crea 16 posts con recetas y portadas de colores en proporción de reel (9:16).
import { mkdirSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import type { Receta } from "../src/comun/receta.ts";

// Nunca escribe en la carpeta real `datos/`: exige una carpeta aparte.
if (!process.env.RECETAS_DATOS) {
  console.error("Falta RECETAS_DATOS. Usa una carpeta vacía de prueba, por ejemplo: RECETAS_DATOS=/tmp/recetas-prueba node scripts/sembrar-prueba.ts");
  process.exit(1);
}
// Se importan después de la comprobación: config.ts crea la carpeta de datos al cargarse.
const { Almacen } = await import("../src/servidor/almacen.ts");
const { DATOS } = await import("../src/servidor/config.ts");
const { normalizar } = await import("../src/servidor/extraer.ts");

const PLATOS: [string, Receta["tipo_plato"], number | null, "receta" | "incompleta" | "no_receta", string][] = [
  ["Pollo tikka masala", "plato principal", 25, "receta", "#c8641e"], ["Panqueques de avena", "desayuno", 15, "receta", "#e3c07a"],
  ["Pesto de albahaca", "salsa", 10, "receta", "#6f9a4c"], ["Shakshuka", "plato principal", 30, "receta", "#b8402f"],
  ["Cheesecake vasco con una costra bien tostada", "postre", 60, "receta", "#d9a066"], ["Brownies", "postre", 40, "receta", "#5a3a2a"],
  ["Empanadas de pino", "plato principal", 90, "receta", "#c9933f"], ["Ensalada de quínoa", "ensalada", 20, "receta", "#8fb27e"],
  ["Curry rojo", "plato principal", null, "incompleta", "#a8322a"], ["Sopa de zapallo", "sopa", 35, "receta", "#e08a2c"],
  ["Tiramisú", "postre", 30, "receta", "#8a6248"], ["Hummus", "entrada", 10, "receta", "#d8c49a"],
  ["Lasaña", "plato principal", 80, "receta", "#b5532c"], ["Galletas de avena", "postre", 25, "receta", "#c49a5c"],
  ["Tour por mi cocina", "otro", null, "no_receta", "#777777"], ["Ceviche", "entrada", 20, "receta", "#e7d7a8"],
];

const almacen = new Almacen(path.join(DATOS, "recetas.db"));
for (const [i, [titulo, tipo, minutos, clase, color]] of PLATOS.entries()) {
  const codigo = `Demo${String(i).padStart(4, "0")}xyz`;
  almacen.agregarPost({ codigo, url: null, conVideo: false, texto: titulo });
  const carpeta = path.join(DATOS, "videos", codigo);
  mkdirSync(carpeta, { recursive: true });
  await sharp({ create: { width: 540, height: 960, channels: 3, background: color } }).jpeg().toFile(path.join(carpeta, "01.jpg"));
  almacen.cambiarPost(codigo, { estado: "listo", miniatura: "01.jpg", autor: "cocina.demo" });
  almacen.guardarRecetas(codigo, [normalizar({
    titulo, clase, falta: clase === "incompleta" ? "Faltan las cantidades." : null, porciones: { valor: 4, estimado: false },
    minutos: { valor: minutos, estimado: false }, dificultad: "fácil", tipo_plato: tipo, ingrediente_principal: "varios", dieta: [],
    ingredientes: [{ grupo: null, nombre: "sal", cantidad: 1, unidad: "pizca", nota: null, estimado: false }],
    pasos: [{ texto: "Mezclar todo.", estimado: false, ingredientes: [0], video: null, desde: null, hasta: null }],
  }, [])]);
}
almacen.cerrar();
console.log(`Listo: ${PLATOS.length} posts en ${DATOS}`);
