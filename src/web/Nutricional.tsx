import { useState } from "react";
import { porPorcion, sePuedeCalcular } from "../comun/nutricion.ts";
import type { RecetaGuardada } from "../comun/receta.ts";
import { api, mensajeDe } from "./api.ts";

/** Información nutricional teórica de una porción. No cambia al ajustar las porciones: se cocina más, pero cada plato es igual. */
export function Nutricional({ receta: { id, datos: d, nutricion }, cambiada }: { receta: RecetaGuardada; cambiada: (r: RecetaGuardada) => void }) {
  const [calculando, setCalculando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (d.clase === "no_receta" || !d.ingredientes.length) return null;
  const calcular = async () => {
    setCalculando(true); setError(null);
    try { cambiada(await api<RecetaGuardada>(`/recetas/${id}/nutricion`, "POST")); } catch (e) { setError(mensajeDe(e)); }
    setCalculando(false);
  };
  if (!nutricion || !d.porciones.valor) return (
    <section className="nutricional">
      <h2>Información nutricional</h2>
      {sePuedeCalcular(d) ? <>
        <p className="suave" role="status">{calculando ? "Calculando. Puede tardar un minuto." : "La IA puede estimarla a partir de los ingredientes."}</p>
        {error && <p className="aviso" role="alert">{error}</p>}
        <button disabled={calculando} onClick={() => void calcular()}>{calculando ? "Calculando…" : "Calcular"}</button>
      </> : <p className="suave">Para calcularla, edita la receta e indica para cuántas porciones es.</p>}
    </section>
  );
  const n = porPorcion(nutricion.total, d.porciones.valor);
  return (
    <section className="nutricional">
      <h2>Información nutricional</h2>
      <p className="autor">Por porción, aproximada</p>
      <ul className="datos">
        <li><b>≈ {n.kcal}</b> kcal</li>
        <li><b>{n.proteinas} g</b> proteínas</li>
        <li><b>{n.carbohidratos} g</b> carbohidratos</li>
        <li><b>{n.grasas} g</b> grasas</li>
      </ul>
      <details>
        <summary>Detalle y cómo se calculó</summary>
        <dl>
          <div><dt>Azúcares</dt><dd>{n.azucares} g</dd></div>
          <div><dt>Grasas saturadas</dt><dd>{n.saturadas} g</dd></div>
          <div><dt>Fibra</dt><dd>{n.fibra} g</dd></div>
          <div><dt>Sodio{nutricion.sinContar.some((s) => /^sal\b/i.test(s)) && ", sin la sal a gusto"}</dt><dd>{n.sodio} mg</dd></div>
        </dl>
        <p className="leyenda">Es una estimación teórica de la IA, a partir de los ingredientes y para {d.porciones.valor} {d.porciones.valor === 1 ? "porción" : "porciones"}. Cambia según las marcas y cuánto te sirvas.</p>
        {nutricion.supuestos.length > 0 && <p className="leyenda">Cantidades supuestas: {nutricion.supuestos.map((s) => `${s.nombre} (${s.gramos}\u00a0g)`).join(", ")}.</p>}
        {nutricion.sinContar.length > 0 && <p className="leyenda">Sin contar: {nutricion.sinContar.join(", ")}.</p>}
      </details>
    </section>
  );
}
