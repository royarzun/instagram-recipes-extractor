import Anthropic from "@anthropic-ai/sdk";
import { leerJson, type Proveedor } from "./proveedor.ts";

export function anthropic(apiKey: string): Proveedor {
  const cliente = new Anthropic({ apiKey });
  return {
    id: "anthropic",
    nombre: "Claude (API)",
    modeloPorDefecto: "claude-opus-5-5",
    async modelos() {
      const ids: string[] = [];
      for await (const m of cliente.models.list()) ids.push(m.id);
      return ids;
    },
    async preguntar({ modelo, imagenes, texto, esquema }) {
      const r = await cliente.messages.stream({
        model: modelo,
        max_tokens: 32_000,
        output_config: { format: { type: "json_schema", schema: esquema } },
        messages: [{
          role: "user",
          content: [
            ...imagenes.map((i) => ({ type: "image" as const, source: { type: "base64" as const, media_type: "image/jpeg" as const, data: i.toString("base64") } })),
            { type: "text" as const, text: texto },
          ],
        }],
      }).finalMessage();
      if (r.stop_reason === "refusal") throw new Error("Claude no quiso procesar este post.");
      if (r.stop_reason === "max_tokens") throw new Error("La respuesta de Claude quedó cortada.");
      return leerJson(r.content.map((b) => (b.type === "text" ? b.text : "")).join(""));
    },
  };
}
