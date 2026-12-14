import type { Ingrediente, Receta } from "./receta.ts";

/** En gramos, salvo `kcal` y `sodio`, que va en miligramos. */
export const NUTRIENTES = ["kcal", "proteinas", "carbohidratos", "azucares", "grasas", "saturadas", "fibra", "sodio"] as const;
export type Nutrientes = Record<(typeof NUTRIENTES)[number], number>;

/** Estimación teórica. Se guarda la de toda la receta: así, corregir las porciones no obliga a calcular de nuevo. */
export interface Nutricion {
  total: Nutrientes;
  /** Ingredientes sin cantidad que pesan en el resultado, con los gramos que supuso la IA. */
  supuestos: { nombre: string; gramos: number }[];
  /** Ingredientes que quedaron fuera: la sal a gusto, un acompañamiento opcional. */
  sinContar: string[];
}

export const sePuedeCalcular = (d: Receta) => d.clase !== "no_receta" && !!d.porciones.valor && d.ingredientes.length > 0;

/** De qué ingredientes salió un cálculo. Si cambian, ya no vale; el grupo y el orden de los pasos no influyen. */
export const firmaDe = (ingredientes: Ingrediente[]) => JSON.stringify(ingredientes.map((i) => [i.cantidad, i.unidad, i.nombre, i.nota]));

/** Redondeado, para no aparentar una precisión que no tiene: energía y sodio de 10 en 10, y el resto sin decimales. */
export function porPorcion(total: Nutrientes, porciones: number): Nutrientes {
  return Object.fromEntries(NUTRIENTES.map((n) => {
    const paso = n === "kcal" || n === "sodio" ? 10 : 1;
    return [n, Math.round(total[n] / porciones / paso) * paso];
  })) as Nutrientes;
}
