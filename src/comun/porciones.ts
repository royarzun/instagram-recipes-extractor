import type { Ingrediente } from "./receta.ts";

const METRICAS = /^(g|gr|gramos?|ml|cc|mililitros?)$/i;
const GRANDES = /^(kg|kilos?|l|lt|litros?)$/i;
const FRACCIONES: [number, string][] = [[0, ""], [1 / 4, "¼"], [1 / 3, "⅓"], [1 / 2, "½"], [2 / 3, "⅔"], [3 / 4, "¾"], [1, ""]];

const decimal = (n: number) => String(Number(n.toFixed(2))).replace(".", ",");

/** Da una cantidad que se pueda medir en una cocina: "1 ¼", no "1,17". */
export function formatoCantidad(cantidad: number, unidad: string | null): string {
  if (cantidad <= 0) return decimal(Math.max(0, cantidad));
  const u = unidad?.trim() ?? "";
  if (METRICAS.test(u)) return decimal(cantidad >= 100 ? Math.round(cantidad / 5) * 5 : cantidad >= 10 ? Math.round(cantidad) : Math.round(cantidad * 2) / 2 || 0.5);
  if (GRANDES.test(u)) return decimal(Math.round(cantidad * 20) / 20 || 0.05);
  if (cantidad >= 10) return String(Math.round(cantidad));
  if (cantidad < 1 / 6) return "⅛";
  let entero = Math.floor(cantidad);
  const resto = cantidad - entero;
  const [valor, simbolo] = FRACCIONES.reduce((a, b) => (Math.abs(b[0] - resto) < Math.abs(a[0] - resto) ? b : a));
  if (valor === 1) entero++;
  return [entero || "", simbolo].filter(Boolean).join(" ");
}

export function textoCantidad(i: Pick<Ingrediente, "cantidad" | "unidad">, factor = 1): string {
  let unidad = i.unidad && !/^(unidad(es)?|u)$/i.test(i.unidad) ? i.unidad.trim() : "";
  if (i.cantidad == null) return unidad;
  let cantidad = i.cantidad * factor;
  const mayor = { g: "kg", ml: "l" }[unidad];
  if (mayor && cantidad >= 1000) { cantidad /= 1000; unidad = mayor; }
  if (cantidad > 1 && /^\p{L}{3,}[aeo]$/u.test(unidad)) unidad += "s";
  return `${formatoCantidad(cantidad, unidad)} ${unidad}`.trim();
}

export function agrupar<T extends { grupo: string | null }>(ingredientes: T[]): { grupo: string | null; items: T[] }[] {
  const grupos = new Map<string | null, T[]>();
  for (const i of ingredientes) {
    const g = i.grupo?.trim() || null;
    grupos.set(g, [...(grupos.get(g) ?? []), i]);
  }
  return [...grupos].map(([grupo, items]) => ({ grupo, items }));
}
