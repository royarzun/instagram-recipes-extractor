import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { RAIZ } from "../config.ts";
import { anthropic } from "./anthropic.ts";
import { compatible } from "./compatible.ts";
import type { Proveedor } from "./proveedor.ts";

/** Solo aparecen los proveedores configurados en .env. */
export async function cargarProveedores(env = process.env): Promise<Proveedor[]> {
  const lista: Proveedor[] = [];
  if (env.GEMINI_API_KEY) lista.push(compatible({ id: "gemini", nombre: "Gemini", url: "https://generativelanguage.googleapis.com/v1beta/openai", apiKey: env.GEMINI_API_KEY, modeloPorDefecto: "gemini-4-hydrogen" }));
  if (env.OPENAI_API_KEY) lista.push(compatible({ id: "openai", nombre: "OpenAI", url: "https://api.openai.com/v1", apiKey: env.OPENAI_API_KEY }));
  if (env.ANTHROPIC_API_KEY) lista.push(anthropic(env.ANTHROPIC_API_KEY));
  if (env.OPENROUTER_API_KEY) lista.push(compatible({ id: "openrouter", nombre: "OpenRouter", url: "https://openrouter.ai/api/v1", apiKey: env.OPENROUTER_API_KEY }));
  if (env.OLLAMA_URL) lista.push(compatible({ id: "ollama", nombre: "Ollama (experimental)", url: env.OLLAMA_URL.replace(/\/$/, "") + "/v1" }));

  // Conectores propios de esta instalación: cada archivo exporta `proveedor`.
  const locales = path.join(RAIZ, "proveedores-locales");
  if (existsSync(locales))
    for (const f of readdirSync(locales).filter((n) => n.endsWith(".ts")))
      lista.push((await import(path.join(locales, f))).proveedor);
  return lista;
}
