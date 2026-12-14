import { setTimeout as esperar } from "node:timers/promises";
import { Agent } from "undici";
import { leerJson, type Proveedor } from "./proveedor.ts";

interface Datos { id: string; nombre: string; url: string; apiKey?: string; modeloPorDefecto?: string }

/**
 * fetch corta a los 5 minutos si el servidor no ha mandado ni los encabezados, y un modelo local mirando un video largo tarda
 * más que eso antes de responder la primera palabra. Aquí el único límite es el de AbortSignal.
 */
const sinLimitePropio = new Agent({ headersTimeout: 0, bodyTimeout: 0 });

/** Cualquier servicio con la API de "chat completions" de OpenAI: Gemini, OpenAI, OpenRouter y Ollama. */
export function compatible({ id, nombre, url, apiKey, modeloPorDefecto }: Datos): Proveedor {
  // En un equipo sin GPU dedicada, Ollama puede tardar varios minutos por receta.
  const minutos = id === "ollama" ? 20 : 10;
  async function pedir(ruta: string, cuerpo?: unknown): Promise<any> {
    for (let intento = 0; ; intento++) {
      const r = await fetch(url + ruta, {
        method: cuerpo ? "POST" : "GET",
        headers: { "content-type": "application/json", ...(apiKey && { authorization: `Bearer ${apiKey}` }) },
        body: cuerpo ? JSON.stringify(cuerpo) : undefined,
        signal: AbortSignal.timeout(cuerpo ? minutos * 60_000 : 20_000),
        dispatcher: sinLimitePropio,
      } as RequestInit).catch((e) => {
        if (e.name === "TimeoutError") throw new Error(`${nombre} tardó más de ${cuerpo ? `${minutos} minutos` : "20 segundos"} en responder.`);
        throw new Error(`No hay conexión con ${nombre}: ${e.cause?.message ?? e.message}`);
      });
      if (r.ok) return r.json();
      if ((r.status === 429 || r.status >= 500) && cuerpo && intento < 3) {
        await esperar(Math.min(Number(r.headers.get("retry-after")) || 5 * 3 ** intento, 60) * 1000);
        continue;
      }
      const detalle = (await r.text()).slice(0, 400);
      if (r.status === 401 || r.status === 403) throw new Error(`${nombre} rechazó la API key.`);
      if (r.status === 429) throw new Error(`Llegaste al límite de uso de ${nombre}. Prueba más tarde. ${detalle}`);
      throw new Error(`${nombre} respondió ${r.status}: ${detalle}`);
    }
  }
  return {
    id, nombre,
    modeloPorDefecto: modeloPorDefecto ?? null,
    async modelos() {
      const { data } = await pedir("/models");
      return (data as { id: string }[]).map((m) => m.id.replace(/^models\//, "")).sort();
    },
    async preguntar({ modelo, imagenes, texto, esquema }) {
      const r = await pedir("/chat/completions", {
        model: modelo,
        messages: [{
          role: "user",
          content: [
            ...imagenes.map((i) => ({ type: "image_url", image_url: { url: `data:image/jpeg;base64,${i.toString("base64")}` } })),
            { type: "text", text: texto },
          ],
        }],
        response_format: { type: "json_schema", json_schema: { name: "recetas", strict: true, schema: esquema } },
        // Los modelos locales chicos a veces se quedan repitiendo hasta llenar el contexto. Una receta larga ocupa unos 3.000
        // tokens: con este tope fallan en minutos y no en media hora.
        ...(id === "ollama" && { max_tokens: 6000 }),
      });
      const eleccion = r.choices?.[0];
      if (eleccion?.finish_reason === "length") throw new Error(`La respuesta de ${nombre} quedó cortada${id === "ollama" ? " o se repitió sin terminar. Prueba con otro modelo" : ""}.`);
      if (!eleccion?.message?.content) throw new Error(`${nombre} no entregó respuesta. ${eleccion?.message?.refusal ?? r.error?.message ?? ""}`.trim());
      return leerJson(eleccion.message.content);
    },
  };
}
