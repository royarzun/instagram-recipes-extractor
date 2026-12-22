// Uso: npm run demo (genera datos-demo/ la primera vez y abre la app), o RECETAS_DATOS=/ruta/vacía node scripts/demo.ts
// Crea una biblioteca de demostración sin contenido de terceros: recetas completas con ilustraciones propias, un video corto
// por receta (una ilustración animada por paso) con su clip en cada paso, nutrición, tableros, historial y lista de compra.
// Sirve para las capturas y el GIF del README, y para probar la interfaz sin bajar nada de Instagram.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { claveDe } from "../src/comun/compras.ts";
import type { Nutrientes } from "../src/comun/nutricion.ts";
import type { Ingrediente, Receta } from "../src/comun/receta.ts";
import { ejecutar } from "../src/servidor/proceso.ts";

if (!process.env.RECETAS_DATOS) {
  console.error("Falta RECETAS_DATOS. Usa una carpeta vacía, por ejemplo: RECETAS_DATOS=/tmp/recetas-demo node scripts/demo.ts");
  process.exit(1);
}
const { Almacen } = await import("../src/servidor/almacen.ts");
const { DATOS } = await import("../src/servidor/config.ts");

// Con --si-falta no hace nada si la demostración ya existe; sin él, se niega a escribir encima.
if (existsSync(path.join(DATOS, "recetas.db"))) {
  if (process.argv.includes("--si-falta")) process.exit(0);
  console.error(`${DATOS} ya tiene datos. Bórrala para generar la demostración de nuevo.`);
  process.exit(1);
}

// ---------- Ilustraciones ----------

const ANCHO = 540, ALTO = 960, SEGUNDOS_POR_PASO = 3;
type Recipiente = "sarten" | "bol" | "olla" | "bandeja" | "plato" | "vaso";
/** Lo que se ve en un paso: dónde está la comida, de qué color es la base y qué trozos tiene encima. */
interface Escena { en: Recipiente; base?: string; trozos?: [color: string, cuantos: number, tamano: number][]; huevos?: number; vapor?: boolean;
  /** Empanadas en filas, del color de la masa. */
  empanadas?: string }

/** Números al azar que se repiten en cada ejecución, para que la demostración sea siempre igual. */
function azar(semilla: number) {
  let s = semilla;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

function mancha(cx: number, cy: number, r: number, color: string, a: () => number, irregular = 0.45) {
  const puntos = Array.from({ length: 7 }, (_, i): [number, number] => {
    const t = (i / 7) * Math.PI * 2, rr = r * (1 - irregular * 0.55 + a() * irregular);
    return [cx + Math.cos(t) * rr, cy + Math.sin(t) * rr];
  });
  const medio = (p: [number, number], q: [number, number]) => `${((p[0] + q[0]) / 2).toFixed(1)},${((p[1] + q[1]) / 2).toFixed(1)}`;
  const curvas = puntos.map((p, i) => `Q${p[0].toFixed(1)},${p[1].toFixed(1)} ${medio(p, puntos[(i + 1) % puntos.length]!)}`);
  return `<path d="M${medio(puntos.at(-1)!, puntos[0]!)} ${curvas.join(" ")} Z" fill="${color}"/>`;
}

function recipiente(en: Recipiente, cx: number, cy: number): { fondo: string; r: number } {
  switch (en) {
    case "sarten": return { r: 190, fondo: `<rect x="${cx - 26}" y="${cy + 200}" width="52" height="300" rx="16" fill="#2b2b2b"/>
      <circle cx="${cx}" cy="${cy}" r="225" fill="#2b2b2b"/><circle cx="${cx}" cy="${cy}" r="200" fill="#3a3a3a"/>` };
    case "olla": return { r: 185, fondo: `<rect x="${cx - 265}" y="${cy - 22}" width="530" height="44" rx="22" fill="#5b5f66"/>
      <circle cx="${cx}" cy="${cy}" r="220" fill="#6c7179"/><circle cx="${cx}" cy="${cy}" r="198" fill="#4a4e55"/>` };
    case "bol": return { r: 170, fondo: `<circle cx="${cx}" cy="${cy + 10}" r="215" fill="rgba(0,0,0,.12)"/>
      <circle cx="${cx}" cy="${cy}" r="210" fill="#f4efe6"/><circle cx="${cx}" cy="${cy}" r="185" fill="#e7dfd2"/>` };
    case "plato": return { r: 150, fondo: `<circle cx="${cx}" cy="${cy + 10}" r="225" fill="rgba(0,0,0,.12)"/>
      <circle cx="${cx}" cy="${cy}" r="220" fill="#fbfaf7"/><circle cx="${cx}" cy="${cy}" r="165" fill="#f1eee8"/>` };
    case "vaso": return { r: 140, fondo: `<circle cx="${cx}" cy="${cy}" r="170" fill="#dfe9ee"/><circle cx="${cx}" cy="${cy}" r="155" fill="#c9dbe3"/>` };
    case "bandeja": return { r: 175, fondo: `<rect x="${cx - 230}" y="${cy - 290}" width="460" height="580" rx="28" fill="#3d3d3d"/>
      <rect x="${cx - 205}" y="${cy - 265}" width="410" height="530" rx="16" fill="#555"/>` };
  }
}

function dibujar(e: Escena, mesa: string, semilla: number): string {
  const a = azar(semilla), cx = ANCHO / 2, cy = ALTO / 2 - 20;
  const { fondo, r } = recipiente(e.en, cx, cy);
  const rayas = Array.from({ length: 12 }, (_, i) => `<rect x="0" y="${i * 80}" width="${ANCHO}" height="40" fill="rgba(255,255,255,.07)"/>`).join("");
  const enBandeja = e.en === "bandeja";
  const base = !e.base ? "" : enBandeja
    ? `<rect x="${cx - 185}" y="${cy - 245}" width="370" height="490" rx="10" fill="${e.base}"/>`
    : mancha(cx, cy, r, e.base, a, e.en === "plato" ? 0.3 : 0.08);
  const dentro = (): [number, number] => {
    if (enBandeja) return [cx - 170 + a() * 340, cy - 230 + a() * 460];
    const t = a() * Math.PI * 2, d = Math.sqrt(a()) * (r * 0.82);
    return [cx + Math.cos(t) * d, cy + Math.sin(t) * d];
  };
  const trozos = (e.trozos ?? []).flatMap(([color, n, t]) => Array.from({ length: n }, () => {
    const [x, y] = dentro();
    return mancha(x, y, t * (0.7 + a() * 0.6), color, a);
  })).join("");
  const huevos = Array.from({ length: e.huevos ?? 0 }, (_, i) => {
    const t = (i / (e.huevos ?? 1)) * Math.PI * 2 + 0.6, x = cx + Math.cos(t) * r * 0.5, y = cy + Math.sin(t) * r * 0.5;
    return mancha(x, y, 52, "#fffdf6", a) + `<circle cx="${x + 4}" cy="${y + 2}" r="21" fill="#f2b51d"/><circle cx="${x - 3}" cy="${y - 5}" r="6" fill="#ffe08a"/>`;
  }).join("");
  const empanadas = !e.empanadas ? "" : Array.from({ length: 6 }, (_, i) => {
    const x = cx - 95 + (i % 2) * 190, y = cy - 170 + Math.floor(i / 2) * 170;
    const borde = Array.from({ length: 9 }, (_, k) => {
      const t = Math.PI + (k / 8) * Math.PI;
      return `<circle cx="${(x + Math.cos(t) * 78).toFixed(1)}" cy="${(y + 18 + Math.sin(t) * 78).toFixed(1)}" r="9" fill="rgba(0,0,0,.12)"/>`;
    }).join("");
    return `<path d="M${x - 85},${y + 22} A85,85 0 0 1 ${x + 85},${y + 22} Z" fill="${e.empanadas}"/>${borde}`;
  }).join("");
  const vapor = !e.vapor ? "" : [0, 1, 2].map((i) =>
    `<path d="M${cx - 60 + i * 60},${cy - r - 40} q-20,-30 0,-60 q20,-30 0,-60" stroke="rgba(255,255,255,.75)" stroke-width="10" fill="none" stroke-linecap="round"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${ANCHO}" height="${ALTO}"><rect width="100%" height="100%" fill="${mesa}"/>${rayas}${fondo}${base}${trozos}${empanadas}${huevos}${vapor}</svg>`;
}

// ---------- Recetas ----------

const ing = (grupo: string | null, nombre: string, cantidad: number | null, unidad: string | null, nota: string | null = null, estimado = false): Ingrediente =>
  ({ grupo, nombre, cantidad, unidad, nota, estimado });
interface Demo {
  titulo: string; mesa: string; tipo: Receta["tipo_plato"]; principal: string; minutos: number; porciones: number; dificultad: Receta["dificultad"];
  dieta: string[]; ingredientes: Ingrediente[]; pasos: { texto: string; ingredientes: number[]; escena: Escena; estimado?: boolean }[];
  nutricion: Nutrientes; tableros: string[]; autor: string;
}

const ROJO = "#c23a2b", TOMATE = "#d9503a", VERDE = "#4f8a3c", HOJA = "#6fae4a", CEBOLLA = "#f1e3b8", AMARILLO = "#f2c14e";

const DEMOS: Demo[] = [
  {
    titulo: "Shakshuka con queso feta", mesa: "#d4a58c", tipo: "plato principal", principal: "huevo", minutos: 30, porciones: 2, dificultad: "fácil",
    dieta: ["vegetariana", "sin gluten"], autor: "cocina.demo", tableros: ["Desayunos", "Rápidas"],
    ingredientes: [ing(null, "aceite de oliva", 2, "cucharada"), ing(null, "cebolla", 1, null, "en pluma"), ing(null, "pimentón rojo", 1, null, "en tiras"),
      ing(null, "ajo", 2, "diente"), ing(null, "comino", 1, "cucharadita"), ing(null, "tomates triturados", 400, "g"), ing(null, "huevos", 4, null),
      ing(null, "queso feta", 80, "g"), ing(null, "cilantro", 1, "puñado", null, true)],
    pasos: [
      { texto: "Sofríe la cebolla y el pimentón en el aceite durante 8 minutos, hasta que estén blandos.", ingredientes: [0, 1, 2], escena: { en: "sarten", base: "#5a4a3a", trozos: [[CEBOLLA, 22, 16], [ROJO, 18, 18]] } },
      { texto: "Agrega el ajo, el comino y el tomate. Cocina 12 minutos a fuego medio hasta que espese.", ingredientes: [3, 4, 5], escena: { en: "sarten", base: TOMATE, trozos: [["#a8322a", 20, 20], [CEBOLLA, 8, 12]], vapor: true } },
      { texto: "Haz cuatro huecos, rompe un huevo en cada uno y tapa 6 minutos.", ingredientes: [6], escena: { en: "sarten", base: TOMATE, trozos: [["#a8322a", 18, 20]], huevos: 4 } },
      { texto: "Termina con el feta desmenuzado y el cilantro.", ingredientes: [7, 8], escena: { en: "sarten", base: TOMATE, trozos: [["#a8322a", 14, 20], ["#fdfbf3", 12, 10], [VERDE, 30, 9]], huevos: 4 } },
    ],
    nutricion: { kcal: 760, proteinas: 42, carbohidratos: 38, azucares: 22, grasas: 50, saturadas: 16, fibra: 10, sodio: 1600 },
  },
  {
    titulo: "Panqueques de avena y plátano", mesa: "#9cc3c9", tipo: "desayuno", principal: "avena", minutos: 15, porciones: 2, dificultad: "fácil",
    dieta: ["vegetariana"], autor: "cocina.demo", tableros: ["Desayunos"],
    ingredientes: [ing(null, "avena", 100, "g"), ing(null, "plátano", 1, null, "maduro"), ing(null, "huevo", 1, null), ing(null, "leche", 120, "ml"),
      ing(null, "polvo de hornear", 1, "cucharadita"), ing("Para servir", "frutillas", 100, "g"), ing("Para servir", "miel", 1, "cucharada")],
    pasos: [
      { texto: "Muele la avena y mézclala con el plátano, el huevo, la leche y el polvo de hornear.", ingredientes: [0, 1, 2, 3, 4], escena: { en: "bol", base: "#e8d3a8", trozos: [["#f6e7a0", 10, 14], ["#cfb27a", 30, 5]] } },
      { texto: "Cocina cucharadas de masa en un sartén caliente, 2 minutos por lado.", ingredientes: [], escena: { en: "sarten", trozos: [["#d9a55a", 4, 58]] } },
      { texto: "Sirve con las frutillas y la miel.", ingredientes: [5, 6], escena: { en: "plato", base: "#d39b4f", trozos: [["#c8873c", 3, 60], ["#d7263d", 8, 16], ["#f2b51d", 4, 10]] } },
    ],
    nutricion: { kcal: 820, proteinas: 26, carbohidratos: 132, azucares: 44, grasas: 18, saturadas: 5, fibra: 14, sodio: 420 },
  },
  {
    titulo: "Pesto de albahaca", mesa: "#e9d8b4", tipo: "salsa", principal: "albahaca", minutos: 10, porciones: 4, dificultad: "fácil",
    dieta: ["vegetariana", "sin gluten"], autor: "cocina.demo", tableros: ["Rápidas"],
    ingredientes: [ing(null, "albahaca", 60, "g"), ing(null, "nueces", 40, "g", "o piñones"), ing(null, "queso parmesano", 50, "g"),
      ing(null, "ajo", 1, "diente"), ing(null, "aceite de oliva", 120, "ml"), ing(null, "sal", 1, "pizca", null, true)],
    pasos: [
      { texto: "Tuesta las nueces en un sartén seco 3 minutos.", ingredientes: [1], escena: { en: "sarten", trozos: [["#b07a3e", 16, 20]] } },
      { texto: "Procesa la albahaca, las nueces, el queso y el ajo.", ingredientes: [0, 2, 3], escena: { en: "vaso", base: VERDE, trozos: [[HOJA, 24, 14], ["#f3e6b5", 8, 8]] } },
      { texto: "Agrega el aceite en hilo y sazona con sal.", ingredientes: [4, 5], escena: { en: "bol", base: "#3f7a2e", trozos: [[HOJA, 14, 8], ["#e3c35a", 6, 10]] } },
    ],
    nutricion: { kcal: 1480, proteinas: 26, carbohidratos: 10, azucares: 2, grasas: 150, saturadas: 26, fibra: 5, sodio: 900 },
  },
  {
    titulo: "Empanadas de pino", mesa: "#b9c7a5", tipo: "plato principal", principal: "carne", minutos: 90, porciones: 6, dificultad: "media",
    dieta: [], autor: "cocina.demo", tableros: ["Para el fin de semana"],
    ingredientes: [ing("Pino", "carne molida", 500, "g"), ing("Pino", "cebolla", 3, null, "en cubos"), ing("Pino", "comino", 1, "cucharadita"),
      ing("Pino", "ají de color", 1, "cucharada"), ing("Pino", "huevos duros", 2, null), ing("Pino", "aceitunas", 6, null), ing("Pino", "pasas", 40, "g", null, true),
      ing("Masa", "harina", 500, "g"), ing("Masa", "manteca", 100, "g", "derretida"), ing("Masa", "salmuera tibia", 250, "ml")],
    pasos: [
      { texto: "Cocina la cebolla con la carne, el comino y el ají de color 20 minutos. Deja enfriar.", ingredientes: [0, 1, 2, 3], escena: { en: "olla", base: "#7a3b22", trozos: [["#5c2b19", 30, 14], [CEBOLLA, 18, 10]], vapor: true } },
      { texto: "Une la harina, la manteca y la salmuera hasta tener una masa lisa.", ingredientes: [7, 8, 9], escena: { en: "bol", base: "#f1e4c8", trozos: [["#e8d6ae", 6, 40]] } },
      { texto: "Rellena cada disco con pino, huevo, una aceituna y pasas, y repulga.", ingredientes: [4, 5, 6], escena: { en: "bandeja", empanadas: "#ecd5a3" } },
      { texto: "Hornea a 200 °C durante 25 minutos, hasta que estén doradas.", ingredientes: [], escena: { en: "bandeja", empanadas: "#cf8f3f" } },
    ],
    nutricion: { kcal: 4300, proteinas: 170, carbohidratos: 430, azucares: 30, grasas: 200, saturadas: 78, fibra: 20, sodio: 5200 },
  },
  {
    titulo: "Ensalada de quínoa", mesa: "#f0c7b4", tipo: "ensalada", principal: "quínoa", minutos: 20, porciones: 3, dificultad: "fácil",
    dieta: ["vegana", "sin gluten"], autor: "cocina.demo", tableros: ["Rápidas"],
    ingredientes: [ing(null, "quínoa", 150, "g"), ing(null, "pepino", 1, null), ing(null, "tomates cherry", 200, "g"), ing(null, "palta", 1, null),
      ing(null, "limón", 1, null, "su jugo"), ing(null, "aceite de oliva", 3, "cucharada")],
    pasos: [
      { texto: "Cuece la quínoa en agua con sal 12 minutos y escúrrela.", ingredientes: [0], escena: { en: "olla", base: "#efe2c2", trozos: [["#e2cf9f", 50, 5]], vapor: true } },
      { texto: "Corta el pepino, los tomates y la palta.", ingredientes: [1, 2, 3], escena: { en: "plato", trozos: [["#7fb069", 10, 18], ["#e4572e", 10, 18], ["#9bc53d", 8, 20]] } },
      { texto: "Mezcla todo con el limón y el aceite.", ingredientes: [4, 5], escena: { en: "bol", base: "#efe2c2", trozos: [["#7fb069", 10, 14], ["#e4572e", 10, 14], ["#9bc53d", 8, 16], ["#e2cf9f", 30, 5]] } },
    ],
    nutricion: { kcal: 1250, proteinas: 26, carbohidratos: 120, azucares: 14, grasas: 72, saturadas: 10, fibra: 26, sodio: 300 },
  },
  {
    titulo: "Brownies", mesa: "#c9b7e0", tipo: "postre", principal: "chocolate", minutos: 40, porciones: 9, dificultad: "fácil",
    dieta: ["vegetariana"], autor: "cocina.demo", tableros: ["Para el fin de semana"],
    ingredientes: [ing(null, "chocolate amargo", 200, "g"), ing(null, "mantequilla", 150, "g"), ing(null, "azúcar", 200, "g"), ing(null, "huevos", 3, null),
      ing(null, "harina", 80, "g"), ing(null, "nueces", 60, "g", null, true)],
    pasos: [
      { texto: "Derrite el chocolate con la mantequilla a baño maría.", ingredientes: [0, 1], escena: { en: "bol", base: "#4a2c1d", trozos: [["#6b3e26", 10, 20]] } },
      { texto: "Bate el azúcar con los huevos y únelo al chocolate. Agrega la harina y las nueces.", ingredientes: [2, 3, 4, 5], escena: { en: "bol", base: "#5a3a2a", trozos: [["#b07a3e", 14, 10]] } },
      { texto: "Hornea a 180 °C por 25 minutos y deja enfriar antes de cortar.", ingredientes: [], escena: { en: "bandeja", base: "#3e2418", trozos: [["#5a3a2a", 20, 30], ["#b07a3e", 10, 9]] } },
    ],
    nutricion: { kcal: 3400, proteinas: 42, carbohidratos: 330, azucares: 250, grasas: 220, saturadas: 120, fibra: 22, sodio: 300 },
  },
  {
    titulo: "Sopa de zapallo", mesa: "#a7c4a0", tipo: "sopa", principal: "zapallo", minutos: 35, porciones: 4, dificultad: "fácil",
    dieta: ["vegetariana", "sin gluten"], autor: "cocina.demo", tableros: [],
    ingredientes: [ing(null, "zapallo", 800, "g", "en cubos"), ing(null, "cebolla", 1, null), ing(null, "caldo de verduras", 800, "ml"),
      ing(null, "crema", 100, "ml"), ing(null, "semillas de zapallo", 2, "cucharada", null, true)],
    pasos: [
      { texto: "Sofríe la cebolla 5 minutos, agrega el zapallo y el caldo, y cuece 20 minutos.", ingredientes: [0, 1, 2], escena: { en: "olla", base: "#f0a43a", trozos: [["#e98a1f", 22, 22], [CEBOLLA, 8, 10]], vapor: true } },
      { texto: "Licúa hasta que quede lisa y agrega la crema.", ingredientes: [3], escena: { en: "olla", base: "#f2a541", trozos: [["#fff2dc", 3, 30]] } },
      { texto: "Sirve con semillas tostadas.", ingredientes: [4], escena: { en: "bol", base: "#f2a541", trozos: [["#fff2dc", 2, 24], ["#5e8b3a", 18, 6]] } },
    ],
    nutricion: { kcal: 820, proteinas: 16, carbohidratos: 96, azucares: 40, grasas: 42, saturadas: 22, fibra: 16, sodio: 2400 },
  },
  {
    titulo: "Ceviche de reineta", mesa: "#f3d9a4", tipo: "entrada", principal: "pescado", minutos: 20, porciones: 4, dificultad: "media",
    dieta: ["sin gluten"], autor: "cocina.demo", tableros: [],
    ingredientes: [ing(null, "reineta", 500, "g", "en cubos"), ing(null, "limones", 6, null, "su jugo"), ing(null, "cebolla morada", 1, null),
      ing(null, "cilantro", 1, "puñado"), ing(null, "ají verde", 1, null, null, true)],
    pasos: [
      { texto: "Cubre el pescado con el jugo de limón y deja reposar 10 minutos.", ingredientes: [0, 1], escena: { en: "bol", base: "#f4f1e6", trozos: [["#fbf8f1", 16, 22]] } },
      { texto: "Agrega la cebolla, el cilantro y el ají, y mezcla.", ingredientes: [2, 3, 4], escena: { en: "bol", base: "#f4f1e6", trozos: [["#fbf8f1", 14, 22], ["#a4457a", 14, 10], [VERDE, 20, 6], [AMARILLO, 4, 6]] } },
    ],
    nutricion: { kcal: 640, proteinas: 104, carbohidratos: 26, azucares: 10, grasas: 12, saturadas: 3, fibra: 4, sodio: 700 },
  },
];

// ---------- Escritura ----------

async function video(d: Demo, carpeta: string, semilla: number) {
  const tmp = path.join(os.tmpdir(), `recetas-demo-${process.pid}-${semilla}`);
  mkdirSync(tmp, { recursive: true });
  const fps = 25, cuadros = SEGUNDOS_POR_PASO * fps;
  const partes: string[] = [];
  for (const [i, p] of d.pasos.entries()) {
    const png = path.join(tmp, `${i}.png`);
    // Al doble de tamaño, para que el acercamiento no pierda nitidez.
    await sharp(Buffer.from(dibujar(p.escena, d.mesa, semilla * 10 + i))).resize(ANCHO * 2, ALTO * 2).png().toFile(png);
    const parte = path.join(tmp, `${i}.mp4`);
    // Acercamiento suave, alternando el sentido del paneo en cada paso.
    const x = i % 2 ? "iw/2-(iw/zoom/2)+on*0.6" : "iw/2-(iw/zoom/2)-on*0.6";
    await ejecutar("ffmpeg", ["-v", "error", "-y", "-loop", "1", "-i", png, "-vf",
      `zoompan=z='1+0.0016*on':x='${x}':y='ih/2-(ih/zoom/2)':d=${cuadros}:s=${ANCHO}x${ALTO}:fps=${fps},format=yuv420p`,
      "-frames:v", String(cuadros), "-c:v", "libx264", "-preset", "veryfast", "-crf", "26", parte]);
    partes.push(`file '${parte}'`);
  }
  const lista = path.join(tmp, "lista.txt");
  writeFileSync(lista, partes.join("\n"));
  await ejecutar("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", lista, "-c", "copy", "-movflags", "+faststart", path.join(carpeta, "01.mp4")]);
  await sharp(Buffer.from(dibujar(d.pasos.at(-1)!.escena, d.mesa, semilla * 10 + d.pasos.length - 1))).jpeg({ quality: 85 }).toFile(path.join(carpeta, "01.jpg"));
}

const almacen = new Almacen(path.join(DATOS, "recetas.db"));
const tableros = new Map<string, number>();
const hoy = new Date();
const haceDias = (n: number) => new Date(hoy.getTime() - n * 86_400_000).toISOString().slice(0, 10);

// Al revés, para que la primera quede como la más reciente, arriba en la biblioteca.
for (const [n, d] of [...DEMOS.entries()].reverse()) {
  const codigo = `Demo${String(n).padStart(4, "0")}xyz`;
  const carpeta = path.join(DATOS, "videos", codigo);
  mkdirSync(carpeta, { recursive: true });
  await video(d, carpeta, n + 1);
  // Enlaces inventados, repartidos entre las redes, para que cada receta muestre de dónde vino. No llevan a ningún post real.
  const red = n % 3;
  const url = [`https://www.instagram.com/p/${codigo}/`, `https://www.tiktok.com/@${d.autor}/video/70000000000000000${n}`,
    `https://www.youtube.com/watch?v=Demo${String(n).padStart(3, "0")}xyzA`][red]!;
  const autor = red === 2 ? "Cocina Demo" : d.autor;
  almacen.agregarPost({ codigo, url, conVideo: true, texto: `${d.titulo}. Receta de demostración.`, videos: ["01.mp4"] });
  almacen.cambiarPost(codigo, { estado: "listo", miniatura: "01.jpg", autor, transcripcion: "" });
  const receta: Receta = {
    titulo: d.titulo, clase: "receta", falta: null, porciones: { valor: d.porciones, estimado: false }, minutos: { valor: d.minutos, estimado: false },
    dificultad: d.dificultad, tipo_plato: d.tipo, ingrediente_principal: d.principal, dieta: d.dieta, ingredientes: d.ingredientes,
    pasos: d.pasos.map((p, i) => ({ texto: p.texto, estimado: p.estimado ?? false, ingredientes: p.ingredientes,
      clip: { video: 1, inicio: i * SEGUNDOS_POR_PASO, fin: (i + 1) * SEGUNDOS_POR_PASO - 0.05 } })),
  };
  almacen.guardarRecetas(codigo, [receta], "Demostración");
  const id = almacen.idsDe(codigo)[0]!;
  almacen.guardarNutricion(id, receta, { total: d.nutricion, supuestos: [], sinContar: ["sal"] });
  const ids = d.tableros.map((t) => tableros.get(t) ?? (tableros.set(t, almacen.crearTablero(t).id), tableros.get(t)!));
  if (ids.length) almacen.ponerTableros(codigo, ids);
  if (n === 1 || n === 4) almacen.marcarCocinada(id, { fecha: haceDias(n), porciones: d.porciones, nota: null });
  // Dos recetas en la lista de compra, con algo que ya está en casa y el cilantro de ambas sumado.
  if (n === 0) almacen.cambiarCompra(id, { enLista: true, porciones: 2, marcas: { [claveDe("aceite de oliva")]: "tengo", [claveDe("comino")]: "tengo" } });
  if (n === 7) almacen.cambiarCompra(id, { enLista: true, porciones: 4, marcas: {} });
  console.log(`✓ ${d.titulo}`);
}
almacen.cerrar();
console.log(`Listo: ${DEMOS.length} recetas de demostración en ${DATOS}`);
