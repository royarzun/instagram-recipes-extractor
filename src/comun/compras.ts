import { z } from "zod";
import { textoCantidad } from "./porciones.ts";
import type { Ingrediente } from "./receta.ts";

/** «tengo»: ya estaba en casa, y no aparece en la lista. «comprado»: se marcó en la lista, y ahí queda tachado. */
export type Marca = "tengo" | "comprado";
type Marcas = Record<string, Marca>;
/** Lo que se sabe de una receta para comprar. Lo que no tiene marca, falta. `porciones` son las elegidas al sumarla a la lista. */
export interface Compra { enLista: boolean; porciones: number | null; marcas: Marcas }
export interface RecetaEnLista { id: number; titulo: string; miniatura: string | null; base: number | null; ingredientes: Ingrediente[]; compra: Compra }

export const CambioCompra = z.object({
  enLista: z.boolean().optional(),
  porciones: z.number().positive().max(999).nullable().optional(),
  /** null quita la marca: vuelve a faltar. */
  marcas: z.record(z.string().max(300), z.enum(["tengo", "comprado"]).nullable()).optional(),
});
export type CambioCompra = z.infer<typeof CambioCompra>;

/**
 * Reconoce el mismo ingrediente escrito de otra forma: «Huevos» y «huevo», «nuez» y «nueces». No es una palabra para mostrar.
 * Solo junta lo que se llama igual: «pimienta» y «pimienta negra» quedan aparte, porque sumar cosas distintas sería peor.
 */
export const claveDe = (nombre: string) => nombre.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  .map((p) => (p.length > 3 ? p.replace(/s$/, "").replace(/e$/, "").replace(/z$/, "c") : p)).join(" ");

/** El agua de la llave no se compra ni se marca. «Agua de coco» o «agua con gas», sí. */
export const seCompra = (i: Pick<Ingrediente, "nombre">) => !/^agua( (muy )?(fr[ií]a|tibia|templada|caliente|hirviendo|helada|potable|del grifo|de la llave))?$/i.test(i.nombre.trim());

const clavesDe = (ingredientes: Ingrediente[]) => [...new Set(ingredientes.filter(seCompra).map((i) => claveDe(i.nombre)))];

/** Un ingrediente que se usa en dos partes de la receta cuenta una vez. */
export function cuantoFalta(ingredientes: Ingrediente[], marcas: Marcas): { faltan: number; total: number } {
  const claves = clavesDe(ingredientes);
  return { faltan: claves.filter((c) => !marcas[c]).length, total: claves.length };
}

/** Aplica un cambio. Al entrar o salir de la lista, lo comprado pasa a ser algo que ya se tiene. */
export function cambiarCompra(c: Compra, cambio: CambioCompra): Compra {
  const marcas = { ...c.marcas }, enLista = cambio.enLista ?? c.enLista;
  for (const [clave, m] of Object.entries(cambio.marcas ?? {})) if (m) marcas[clave] = m; else delete marcas[clave];
  if (enLista !== c.enLista) for (const clave of Object.keys(marcas)) marcas[clave] = "tengo";
  return { enLista, porciones: cambio.porciones === undefined ? c.porciones : cambio.porciones, marcas };
}

/** Marca o desmarca un ingrediente en todas las recetas de la lista que lo necesitan. No toca las que ya lo tenían en casa. */
export const comprar = <T extends Pick<RecetaEnLista, "ingredientes" | "compra">>(recetas: T[], clave: string, comprado: boolean): T[] => recetas.map((r) => {
  if (r.compra.marcas[clave] === "tengo" || !clavesDe(r.ingredientes).includes(clave)) return r;
  const { [clave]: _, ...resto } = r.compra.marcas;
  return { ...r, compra: { ...r.compra, marcas: comprado ? { ...resto, [clave]: "comprado" as const } : resto } };
});

const UNIDADES: [RegExp, string, number][] = [[/^(g|gr|gramos?)$/, "g", 1], [/^(kg|kilos?|kilogramos?)$/, "g", 1000], [/^(ml|cc|mililitros?)$/, "ml", 1], [/^(l|lt|litros?)$/, "ml", 1000], [/^(u|unidad(es)?|)$/, "", 1]];
/** A la misma unidad, para poder sumar. Cucharadas y tazas no se pasan a gramos: depende del ingrediente. */
function enComun(unidad: string | null): [string, number] {
  const u = (unidad ?? "").trim().toLowerCase();
  const conocida = UNIDADES.find(([r]) => r.test(u));
  return conocida ? [conocida[1], conocida[2]] : [u.replace(/(?<=[aeo])s$/, ""), 1];
}

/** Una línea de la lista: un ingrediente con lo que suman todas las recetas que lo necesitan. */
export interface Linea { clave: string; nombre: string; cantidad: string; estimado: boolean; notas: string[]; recetas: string[]; comprado: boolean }

export function juntar(recetas: RecetaEnLista[]): Linea[] {
  const porClave = new Map<string, { i: Ingrediente; factor: number; receta: string; comprado: boolean }[]>();
  for (const r of recetas) for (const i of r.ingredientes) {
    const clave = claveDe(i.nombre), marca = r.compra.marcas[clave];
    if (marca === "tengo" || !seCompra(i)) continue;
    porClave.set(clave, [...(porClave.get(clave) ?? []), { i, factor: r.base && r.compra.porciones ? r.compra.porciones / r.base : 1, receta: r.titulo, comprado: marca === "comprado" }]);
  }
  return [...porClave].map(([clave, todos]) => {
    // Si ya se compró para una receta y después se suma otra, se pide solo lo que falta.
    const comprado = todos.every((x) => x.comprado), usos = comprado ? todos : todos.filter((x) => !x.comprado);
    const sumas = new Map<string, number>();
    let sinMedida = false;
    for (const { i, factor } of usos) {
      if (i.cantidad == null) { sinMedida = true; continue; }
      const [unidad, por] = enComun(i.unidad);
      sumas.set(unidad, (sumas.get(unidad) ?? 0) + i.cantidad * factor * por);
    }
    const medidas = [...sumas].map(([unidad, cantidad]) => textoCantidad({ cantidad, unidad: unidad || null })).join(" + ");
    return { clave, nombre: usos[0]!.i.nombre, cantidad: medidas && sinMedida ? `${medidas} y algo más` : medidas, comprado,
      estimado: usos.some((x) => x.i.estimado && x.i.cantidad != null), notas: [...new Set(usos.flatMap((x) => x.i.nota?.trim() || []))], recetas: [...new Set(usos.map((x) => x.receta))] };
  });
}

/** Lo que falta, como texto para mandarlo o guardarlo en el teléfono. */
export const textoLista = (lineas: Linea[]) => lineas.filter((l) => !l.comprado).map((l) => `- ${l.nombre}${l.cantidad && `: ${l.cantidad}`}`).join("\n");
