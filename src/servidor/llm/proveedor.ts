export interface Pregunta { modelo: string; imagenes: Buffer[]; texto: string; esquema: Record<string, unknown> }

/** Un LLM capaz de mirar imágenes y responder JSON. Quien lo usa valida la respuesta. */
export interface Proveedor {
  id: string;
  nombre: string;
  modeloPorDefecto: string | null;
  modelos(): Promise<string[]>;
  preguntar(p: Pregunta): Promise<unknown>;
}

export function leerJson(texto: string): unknown {
  const limpio = texto.trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
  try { return JSON.parse(limpio); } catch { throw new Error("El modelo no respondió con un JSON válido."); }
}
