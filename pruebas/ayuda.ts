import type { Receta, RespuestaIA } from "../src/comun/receta.ts";
import type { Proveedor } from "../src/servidor/llm/proveedor.ts";

type RecetaIA = RespuestaIA["recetas"][number];

export const ingrediente = (nombre: string, mas: Partial<Receta["ingredientes"][number]> = {}) =>
  ({ grupo: null, nombre, cantidad: 1, unidad: null, nota: null, estimado: false, ...mas });
export const paso = (texto: string, mas: Partial<RecetaIA["pasos"][number]> = {}) =>
  ({ texto, estimado: false, ingredientes: [], video: null, desde: null, hasta: null, ...mas });

export const recetaIA = (mas: Partial<RecetaIA> = {}): RecetaIA => ({
  titulo: "Tortilla", clase: "receta", falta: null, porciones: { valor: 2, estimado: false }, minutos: { valor: 10, estimado: false },
  dificultad: "fácil", tipo_plato: "plato principal", ingrediente_principal: "huevo", dieta: [],
  ingredientes: [ingrediente("huevo"), ingrediente("queso")], pasos: [paso("Batir"), paso("Cocinar")], ...mas,
});

/** Un LLM de mentira que entrega respuestas preparadas y recuerda qué le preguntaron. */
export function proveedorFalso(...respuestas: unknown[]) {
  const preguntas: Parameters<Proveedor["preguntar"]>[0][] = [];
  const proveedor: Proveedor = {
    id: "falso", nombre: "Falso", modeloPorDefecto: "m", modelos: async () => ["m"],
    async preguntar(p) { preguntas.push(p); const r = respuestas.length > 1 ? respuestas.shift() : respuestas[0]; if (r instanceof Error) throw r; return r; },
  };
  return { proveedor, preguntas };
}
