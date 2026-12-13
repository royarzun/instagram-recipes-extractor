import { textoCantidad } from "../comun/porciones.ts";
import type { RecetaGuardada } from "../comun/receta.ts";

/** Receta en el formato schema.org/Recipe, para llevarla a otras apps. Ese formato no tiene grupos de ingredientes. */
export function aSchemaOrg({ datos: d, post }: RecetaGuardada) {
  return {
    "@context": "https://schema.org",
    "@type": "Recipe",
    name: d.titulo,
    ...(post.autor && { author: { "@type": "Person", name: post.autor } }),
    ...(post.url && { url: post.url }),
    ...(d.porciones.valor && { recipeYield: `${d.porciones.valor} porciones` }),
    ...(d.minutos.valor && { totalTime: `PT${Math.round(d.minutos.valor)}M` }),
    recipeCategory: d.tipo_plato,
    keywords: [d.ingrediente_principal, ...d.dieta].join(", "),
    recipeIngredient: d.ingredientes.map((i) => `${textoCantidad(i)} ${i.nombre}${i.nota ? ` (${i.nota})` : ""}`.trim()),
    recipeInstructions: d.pasos.map((p) => ({ "@type": "HowToStep", text: p.texto })),
  };
}
