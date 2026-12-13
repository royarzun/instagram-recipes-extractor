import { setTimeout as esperar } from "node:timers/promises";
import { leerJson, type Proveedor } from "./proveedor.ts";

interface Datos { id: string; nombre: string; url: string; apiKey?: string; modeloPorDefecto?: string }

/** Cualquier servicio con la API de "chat completions" de OpenAI: Gemini, OpenAI, OpenRouter y Ollama. */
export function compatible({ id, nombre, url, apiKey, modeloPorDefecto }: Datos): Proveedor {
  async function pedir(ruta: string, cuerpo?: unknown): Promise<any> {
    for (let intento = 0; ; intento++) {
      const r = await fetch(url + ruta, {
        method: cuerpo ? "POST" : "GET",
        headers: { "content-type": "application/json", ...(apiKey && { authorization: `Bearer ${apiKey}` }) },
        body: cuerpo ? JSON.stringify(cuerpo) : undefined,
        signal: AbortSignal.timeout(cuerpo ? 600_000 : 20_000),
      }).catch((e) => { throw new Error(`No hay conexión con ${nombre}: ${e.cause?.message ?? e.message}`); });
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
      });
      const eleccion = r.choices?.[0];
      if (eleccion?.finish_reason === "length") throw new Error(`La respuesta de ${nombre} quedó cortada.`);
      if (!eleccion?.message?.content) throw new Error(`${nombre} no entregó respuesta. ${eleccion?.message?.refusal ?? r.error?.message ?? ""}`.trim());
      return leerJson(eleccion.message.content);
    },
  };
}
