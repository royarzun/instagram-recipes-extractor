import { porPorcion } from "../comun/nutricion.ts";
import { textoCantidad } from "../comun/porciones.ts";
import type { RecetaGuardada } from "../comun/receta.ts";

/** Receta en el formato schema.org/Recipe, para llevarla a otras apps. Ese formato no tiene grupos de ingredientes. */
export function aSchemaOrg({ datos: d, post, nutricion }: RecetaGuardada) {
  const n = nutricion && d.porciones.valor ? porPorcion(nutricion.total, d.porciones.valor) : null;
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
    ...(n && { nutrition: { "@type": "NutritionInformation", servingSize: "1 porción", calories: `${n.kcal} kcal`, proteinContent: `${n.proteinas} g`,
      carbohydrateContent: `${n.carbohidratos} g`, sugarContent: `${n.azucares} g`, fatContent: `${n.grasas} g`, saturatedFatContent: `${n.saturadas} g`,
      fiberContent: `${n.fibra} g`, sodiumContent: `${n.sodio} mg` } }),
    recipeIngredient: d.ingredientes.map((i) => `${textoCantidad(i)} ${i.nombre}${i.nota ? ` (${i.nota})` : ""}`.trim()),
    recipeInstructions: d.pasos.map((p) => ({ "@type": "HowToStep", text: p.texto })),
  };
}
