import { useState } from "react";
import type { Calidad, CambioEvaluacion, RecetaGuardada } from "../comun/receta.ts";
import { api, mensajeDe, useApi } from "./api.ts";

/** Sí o No que se desmarca al tocarlo de nuevo. */
function SiNo({ valor, cambiar, etiqueta, textos = ["Sí", "No"] }: { valor: boolean | null | undefined; cambiar: (v: boolean | null) => void; etiqueta: string; textos?: [string, string] }) {
  return (
    <div className="fichitas" role="group" aria-label={etiqueta}>
      {([true, false] as const).map((v, i) => (
        <button key={i} type="button" className="fichita" aria-pressed={valor === v} onClick={() => cambiar(valor === v ? null : v)}>{textos[i]}</button>
      ))}
    </div>
  );
}

/** Para medir el criterio de docs/diseno.md: recetas cocinables sin corregir y clips que muestran su paso. */
export function Evaluar({ receta, cambiada }: { receta: RecetaGuardada; cambiada: (r: RecetaGuardada) => void }) {
  const [aviso, setAviso] = useState<string | null>(null);
  const { evaluacion: e, datos: d } = receta;
  const conClip = d.pasos.flatMap((p, i) => (p.clip ? [{ p, i }] : []));
  const marcados = (e.cocinable !== null ? 1 : 0) + Object.keys(e.clips).length;
  const guardar = async (cambio: CambioEvaluacion) => {
    try { cambiada(await api<RecetaGuardada>(`/recetas/${receta.id}/evaluacion`, "PUT", cambio)); setAviso(null); } catch (err) { setAviso(mensajeDe(err)); }
  };
  return (
    <details className="evaluar">
      <summary>¿Salió bien? {marcados > 0 && <span className="suave">· {marcados} de {conClip.length + 1} respondidas</span>}</summary>
      <p className="suave">Sirve para medir qué tan bien arma las recetas {receta.modelo ?? "el LLM"}. Responde pensando en la versión que armó la IA, antes de tus cambios.</p>
      <h3>¿Se puede cocinar tal como está, sin corregir nada?</h3>
      <SiNo etiqueta="Se puede cocinar sin corregir" valor={e.cocinable} cambiar={(v) => void guardar({ cocinable: v })} />
      {conClip.length > 0 && <>
        <h3>¿Cada clip muestra lo que dice su paso?</h3>
        <p className="suave">Cuenta como bien si la acción se ve con un segundo de diferencia como máximo.</p>
        <ol className="evaluar-clips">
          {conClip.map(({ p, i }) => (
            <li key={i}><span><b>{i + 1}.</b> {p.texto}</span>
              <SiNo etiqueta={`Clip del paso ${i + 1}`} textos={["Bien", "Mal"]} valor={e.clips[i]} cambiar={(v) => void guardar({ clips: { [i]: v } })} /></li>
          ))}
        </ol>
      </>}
      {aviso && <p className="aviso" role="alert">{aviso}</p>}
      <p><a href="#/ajustes">Ver los resultados</a></p>
    </details>
  );
}

interface DatosCalidad { meta: { proporcion: number; minimo: number; modelos: number }; modelos: Calidad[] }
const porcentaje = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

/** El resultado contra el criterio para seguir. */
export function ResumenCalidad() {
  const { datos, error, recargar } = useApi<DatosCalidad>("/calidad");
  const [aviso, setAviso] = useState<string | null>(null);
  if (!datos) return error ? <p className="aviso" role="alert">{error}</p> : null;
  const { meta, modelos } = datos;
  const veredicto = (c: Calidad) => {
    const faltan = Math.max(0, meta.minimo - c.recetas.evaluadas), faltanClips = Math.max(0, meta.minimo - c.clips.evaluados);
    if (faltan || faltanClips) return { cumple: false, texto: `Faltan ${[faltan && `${faltan} ${faltan === 1 ? "receta" : "recetas"}`, faltanClips && `${faltanClips} ${faltanClips === 1 ? "clip" : "clips"}`].filter(Boolean).join(" y ")} por evaluar.` };
    const cumple = c.recetas.buenas / c.recetas.evaluadas >= meta.proporcion && c.clips.buenos / c.clips.evaluados >= meta.proporcion;
    return { cumple, texto: cumple ? "Cumple la meta." : "Está bajo la meta." };
  };
  const cumplen = modelos.filter((c) => veredicto(c).cumple).length;
  const borrar = async () => {
    if (!confirm("Se borran todas las respuestas de ¿Salió bien?. Las recetas no cambian. ¿Continuar?")) return;
    try { await api("/calidad", "DELETE"); setAviso(null); await recargar(); } catch (e) { setAviso(mensajeDe(e)); }
  };
  const meta100 = Math.round(meta.proporcion * 100);
  return (
    <section>
      <h2>Calidad</h2>
      <p className="suave">La meta es que al menos {meta100} % de las recetas se cocinen sin corregir y {meta100} % de los clips muestren su paso, con al
        menos {meta.minimo} de cada uno evaluados, en {meta.modelos} LLM distintos. Responde en cada receta, en «¿Salió bien?».</p>
      {!modelos.length ? <p>Todavía no has evaluado ninguna receta.</p> : <>
        <p><b>{cumplen} de {meta.modelos}</b> LLM cumplen la meta.</p>
        <ul className="calidad">
          {modelos.map((c) => {
            const v = veredicto(c);
            return (
              <li key={c.modelo ?? ""}><h3>{c.modelo ?? "Modelo sin registrar"}</h3>
                <p>Cocinables sin corregir: <b>{c.recetas.buenas} de {c.recetas.evaluadas}</b>{c.recetas.evaluadas > 0 && ` (${porcentaje(c.recetas.buenas, c.recetas.evaluadas)} %)`}</p>
                <p>Clips correctos: <b>{c.clips.buenos} de {c.clips.evaluados}</b>{c.clips.evaluados > 0 && ` (${porcentaje(c.clips.buenos, c.clips.evaluados)} %)`}</p>
                <p className={v.cumple ? "" : "suave"}>{v.texto}</p></li>
            );
          })}
        </ul>
        <button type="button" onClick={() => void borrar()}>Empezar de cero</button>
      </>}
      {aviso && <p className="aviso" role="alert">{aviso}</p>}
    </section>
  );
}
